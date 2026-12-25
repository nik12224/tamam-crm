import {
  currentStage,
  type IPayment,
  type IProject,
  type IProjectStage,
  type ITask,
  type TPhase,
  type TTaskSide,
} from '../domain/project';
import { TEMPLATE_STAGES } from '../domain/projectTemplates';
import type {
  TPaymentCreateInput,
  TPaymentPatchInput,
  TProjectCreateInput,
  TStageInput,
  TTaskCreateInput,
  TTaskPatchInput,
} from '../validation/project';

/** Номера записей приходят снаружи, чтобы правила оставались чистыми и проверялись тестами. */
export type TNewId = () => string;

/** Запись проекта: что сохранить, что убрать и что написать в историю. */
export interface IProjectChange {
  project: IProject;
  history: string[];
  removedStages?: string[];
}

export const rub = (n: number): string => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`;

/** Этап будущего проекта вместе с его задачами и оплатами. */
export interface IStagePlan {
  title: string;
  phase: TPhase;
  goal?: string | undefined;
  tasks?:
    | readonly {
        title: string;
        who?: TTaskSide | undefined;
        due?: string | undefined;
        /** Не указано: на пройденном этапе сделано, на остальных нет. */
        done?: boolean | undefined;
      }[]
    | undefined;
  payments?: readonly { title: string; amount: number; paid?: boolean | undefined }[] | undefined;
}

type TCardInput = Pick<TProjectCreateInput, 'name' | 'client' | 'what' | 'due' | 'note'>;

/** Проект по готовому плану этапов. startAt: место текущего этапа, предыдущие пройдены. */
export function buildProject(
  card: TCardInput,
  plan: readonly IStagePlan[],
  startAt: number,
  leadId: string | null,
  now: number,
  newId: TNewId,
): IProjectChange {
  const id = newId();
  const at = Math.min(startAt, plan.length - 1);
  const stages: IProjectStage[] = [];
  const tasks: ITask[] = [];
  const payments: IPayment[] = [];
  plan.forEach((s, pos) => {
    const stageId = newId();
    const passed = pos < at;
    stages.push({
      id: stageId,
      pos,
      title: s.title,
      phase: s.phase,
      goal: s.goal ?? '',
      startedAt: pos <= at ? now : null,
      doneAt: passed ? now : null,
    });
    for (const t of s.tasks ?? []) {
      tasks.push({
        id: newId(),
        projectId: id,
        stageId,
        title: t.title,
        who: t.who ?? 'me',
        due: t.due ?? '',
        doneAt: (t.done ?? passed) ? now : null,
        pos: tasks.length,
        created: now,
      });
    }
    for (const x of s.payments ?? []) {
      payments.push({
        id: newId(),
        projectId: id,
        stageId,
        title: x.title,
        amount: x.amount,
        paidAt: x.paid ? now : null,
        pos: payments.length,
      });
    }
  });
  const project: IProject = {
    id,
    leadId,
    name: card.name,
    client: card.client ?? '',
    what: card.what ?? '',
    due: card.due ?? '',
    note: card.note ?? '',
    created: now,
    updated: now,
    stages,
    tasks,
    payments,
  };
  const total = payments.reduce((s, x) => s + x.amount, 0);
  const got = payments.reduce((s, x) => s + (x.paidAt === null ? 0 : x.amount), 0);
  const history = [`Проект создан${total > 0 ? `: ${rub(total)}` : ''}`];
  if (got > 0) history.push(`Получено: ${rub(got)}`);
  return { project, history };
}

/** Новый проект: своя копия этапов из заготовки, задачи и оплаты по этапам. */
export function createProject(
  input: TProjectCreateInput,
  leadId: string | null,
  now: number,
  newId: TNewId,
): IProjectChange {
  const total = input.total ?? 0;
  const half = input.payPlan !== 'full';
  // нечётная сумма: лишний рубль берём сразу
  const first = half ? Math.ceil(total / 2) : total;
  const parts = {
    first: { title: half ? 'Предоплата' : 'Оплата', amount: first, paid: input.firstPaid },
    rest: { title: 'Остаток', amount: total - first },
  };
  const plan = TEMPLATE_STAGES[input.template].map((t): IStagePlan => ({
    title: t.title,
    phase: t.phase,
    goal: t.goal,
    tasks: t.tasks.map(([who, title]) => ({ who, title })),
    payments: t.pay && parts[t.pay].amount > 0 ? [parts[t.pay]] : [],
  }));
  return buildProject(input, plan, input.startAt ?? 0, leadId, now, newId);
}

/** «Этап готов»: закрывает текущий этап и открывает следующий. Незакрытые задачи остаются видны. */
export function finishStage(p: IProject, stageId: string, now: number): IProjectChange | null {
  const current = currentStage(p);
  // двойное нажатие или второе устройство: этап уже закрыт, второй раз дорогу не двигаем
  if (!current || current.id !== stageId) return null;
  const next = p.stages.find((s) => s.doneAt === null && s.id !== stageId) ?? null;
  const stages = p.stages.map((s) =>
    s.id === stageId ? { ...s, doneAt: now } : s.id === next?.id ? { ...s, startedAt: now } : s,
  );
  return {
    project: { ...p, stages, updated: now },
    history: [
      `Этап готов: ${current.title}. ${next ? `Дальше: ${next.title}` : 'Проект закончен'}`,
    ],
  };
}

/** Вернуться на пройденный этап: он и всё после него снова не закрыты. */
export function reopenStage(p: IProject, stageId: string, now: number): IProjectChange | null {
  const target = p.stages.find((s) => s.id === stageId);
  if (!target || target.doneAt === null) return null;
  const stages = p.stages.map((s) => {
    if (s.pos < target.pos) return s;
    return { ...s, doneAt: null, startedAt: s.id === stageId ? now : null };
  });
  return {
    project: { ...p, stages, updated: now },
    history: [`Вернулись на этап: ${target.title}`],
  };
}

/**
 * Новый список этапов. Порядок задаёт список. Пройденные этапы всегда стоят в начале дороги,
 * поэтому новый этап между пройденными считается пройденным вместе с ними.
 * Задачи и оплаты убранного этапа переезжают на соседний, чтобы ничего не пропало молча.
 */
export function replaceStages(
  p: IProject,
  input: readonly TStageInput[],
  now: number,
  newId: TNewId,
): IProjectChange {
  const old = new Map(p.stages.map((s) => [s.id, s]));
  const used = new Set<string>();
  const draft = input.map((s, pos): IProjectStage => {
    const was = s.id && !used.has(s.id) ? old.get(s.id) : undefined;
    if (was) used.add(was.id);
    return {
      id: was?.id ?? newId(),
      pos,
      title: s.title,
      phase: s.phase,
      goal: s.goal,
      startedAt: was?.startedAt ?? null,
      doneAt: was?.doneAt ?? null,
    };
  });
  const cur = currentStage(p);
  // текущий этап остаётся текущим; его убрали или всё пройдено: встаём после последнего пройденного
  const kept = cur ? draft.findIndex((s) => s.id === cur.id) : -1;
  const lastDone = draft.reduce((at, s, i) => (s.doneAt !== null ? i : at), -1);
  const at = kept >= 0 ? kept : lastDone + 1;
  const stages = draft.map((s, i) => ({
    ...s,
    doneAt: i < at ? (s.doneAt ?? now) : null,
    startedAt: i < at ? s.startedAt : i === at ? (s.startedAt ?? now) : null,
  }));

  const removedStages = p.stages.filter((s) => !used.has(s.id)).map((s) => s.id);
  const home = new Map<string, string>();
  for (const id of removedStages) {
    const pos = old.get(id)!.pos;
    const near = p.stages
      .filter((s) => used.has(s.id))
      .sort((a, b) => Math.abs(a.pos - pos) - Math.abs(b.pos - pos) || b.pos - a.pos)[0];
    home.set(id, near?.id ?? stages[0]!.id);
  }
  const move = <T extends { stageId: string | null }>(x: T): T =>
    x.stageId && home.has(x.stageId) ? { ...x, stageId: home.get(x.stageId)! } : x;
  return {
    project: {
      ...p,
      stages,
      tasks: p.tasks.map(move),
      payments: p.payments.map(move),
      updated: now,
    },
    history: ['Этапы изменены'],
    removedStages,
  };
}

/** Этап для новой задачи: указанный, если он из этого проекта, иначе текущий. */
export const stageFor = (p: IProject, stageId: string | null | undefined): string | null =>
  p.stages.some((s) => s.id === stageId)
    ? (stageId as string)
    : (currentStage(p)?.id ?? p.stages.at(-1)?.id ?? null);

export function createTask(
  input: TTaskCreateInput,
  p: IProject | null,
  now: number,
  newId: TNewId,
): ITask {
  return {
    id: newId(),
    projectId: p?.id ?? null,
    stageId: p ? stageFor(p, input.stageId) : null,
    title: input.title,
    // без проекта ждать некого
    who: p ? (input.who ?? 'me') : 'me',
    due: input.due ?? '',
    doneAt: null,
    pos: p ? Math.max(-1, ...p.tasks.map((t) => t.pos)) + 1 : 0,
    created: now,
  };
}

export function patchTask(
  t: ITask,
  patch: TTaskPatchInput,
  p: IProject | null,
  now: number,
): { task: ITask; history: string[] } {
  const { done, stageId, who, ...rest } = patch;
  const task: ITask = { ...t, ...rest };
  if (p && who) task.who = who;
  if (p && stageId !== undefined) task.stageId = stageFor(p, stageId);
  if (done !== undefined) task.doneAt = done ? (t.doneAt ?? now) : null;
  const history: string[] = [];
  if (done === true && t.doneAt === null)
    history.push(`${task.who === 'client' ? 'Пришло от клиента' : 'Сделано'}: ${task.title}`);
  if (done === false && t.doneAt !== null) history.push(`Снова в работе: ${task.title}`);
  return { task, history };
}

export function createPayment(
  input: TPaymentCreateInput,
  p: IProject,
  now: number,
  newId: TNewId,
): { payment: IPayment; history: string[] } {
  const payment: IPayment = {
    id: newId(),
    projectId: p.id,
    stageId: stageFor(p, input.stageId),
    title: input.title,
    amount: input.amount,
    paidAt: input.paid ? now : null,
    pos: Math.max(-1, ...p.payments.map((x) => x.pos)) + 1,
  };
  return {
    payment,
    history: [`${input.paid ? 'Получено' : 'Новая оплата'}: ${input.title}, ${rub(input.amount)}`],
  };
}

export function patchPayment(
  x: IPayment,
  patch: TPaymentPatchInput,
  p: IProject,
  now: number,
): { payment: IPayment; history: string[] } {
  const { paid, stageId, ...rest } = patch;
  const payment: IPayment = { ...x, ...rest };
  if (stageId !== undefined) payment.stageId = stageFor(p, stageId);
  if (paid !== undefined) payment.paidAt = paid ? (x.paidAt ?? now) : null;
  const history: string[] = [];
  if (payment.amount !== x.amount)
    history.push(`${payment.title}: было ${rub(x.amount)}, стало ${rub(payment.amount)}`);
  if (paid === true && x.paidAt === null)
    history.push(`Получено: ${payment.title}, ${rub(payment.amount)}`);
  if (paid === false && x.paidAt !== null)
    history.push(`Отметка об оплате снята: ${payment.title}, ${rub(payment.amount)}`);
  return { payment, history };
}
