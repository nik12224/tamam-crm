import {
  currentStage,
  PHASES,
  type IPayment,
  type IProject,
  type IProjectStage,
  type ITask,
} from '../../server/domain/project';
import { MONTHS_SHORT } from '../../shared/config/time';
import { addDaysIso, daysBetween, isoOf, parseIso, plural, todayIso } from '../../shared/lib/date';

export { currentStage };

/** Столько дней без единой записи: проект «стоит», об этом говорим на карточке. */
export const IDLE_DAYS = 5;
const PERCENT = 100;
const PHASE_WIDTH = PERCENT / PHASES.length;

/** Этапы, до которых дорога уже дошла: пройденные и текущий. Закончен: все. */
export function reachedStages(p: IProject): Set<string> {
  const cur = currentStage(p);
  return new Set(p.stages.filter((s) => !cur || s.pos <= cur.pos).map((s) => s.id));
}

/** Дело «на сейчас»: этап уже наступил (или задача без этапа). Недоделанное с прошлых этапов тоже тут. */
const inReach = (stageId: string | null, reached: Set<string>): boolean =>
  stageId === null || reached.has(stageId);

const byDue = (a: ITask, b: ITask): number =>
  (a.due || '9').localeCompare(b.due || '9') || a.pos - b.pos || a.created - b.created;

/** Мои открытые дела по проекту, которые можно делать уже сейчас, ближайшие первыми. */
export function myTasks(p: IProject, today = todayIso()): ITask[] {
  const reached = reachedStages(p);
  return p.tasks
    .filter(
      (t) =>
        t.who === 'me' &&
        t.doneAt === null &&
        (inReach(t.stageId, reached) || (t.due !== '' && t.due <= today)),
    )
    .sort(byDue);
}

export interface IWaiting {
  tasks: ITask[];
  payments: IPayment[];
  /** Сколько из этого ещё не пришло. */
  open: number;
  /** Сколько полных дней ждём. */
  days: number;
}

/**
 * Чего ждём от клиента: на текущем этапе весь список (и что уже пришло), с прошлых этапов только
 * то, что он так и не сделал. null: ничего не ждём.
 */
export function waitingFor(p: IProject, now = new Date()): IWaiting | null {
  const cur = currentStage(p);
  const reached = reachedStages(p);
  const shown = (stageId: string | null, done: boolean) =>
    stageId === cur?.id || (!done && inReach(stageId, reached));
  const tasks = p.tasks.filter((t) => t.who === 'client' && shown(t.stageId, t.doneAt !== null));
  const payments = p.payments.filter((x) => shown(x.stageId, x.paidAt !== null));
  const openTasks = tasks.filter((t) => t.doneAt === null);
  const openPays = payments.filter((x) => x.paidAt === null);
  if (openTasks.length + openPays.length === 0) return null;
  // ждём с начала этапа, а просьбу, добавленную позже, с момента, когда её добавили
  const start = cur?.startedAt ?? p.updated;
  const since = openPays.length
    ? start
    : Math.max(start, Math.min(...openTasks.map((t) => t.created)));
  return {
    tasks,
    payments,
    open: openTasks.length + openPays.length,
    days: Math.max(0, daysBetween(isoOf(new Date(since)), todayIso(now))),
  };
}

export type TTone = 'red' | 'teal' | 'amber' | 'plain' | 'green';
export interface IPill {
  text: string;
  tone: TTone;
}

/** Срок коротко: «вчера», «3 дн назад», «сегодня», «завтра», «30 дек». */
export function dueLabel(due: string, today = todayIso()): IPill | null {
  if (!due) return null;
  const d = daysBetween(today, due);
  if (d < 0) return { text: d === -1 ? 'вчера' : `${-d} дн назад`, tone: 'red' };
  if (d === 0) return { text: 'сегодня', tone: 'teal' };
  if (d === 1) return { text: 'завтра', tone: 'plain' };
  return { text: dayShort(due), tone: 'plain' };
}

/** «30 дек» */
export function dayShort(iso: string): string {
  const date = parseIso(iso);
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()] ?? ''}`;
}

/** Чей ход: горящее моё дело важнее ожидания клиента. */
export function turnOf(p: IProject, now = new Date()): IPill {
  const today = todayIso(now);
  if (!currentStage(p) && myTasks(p, today).length === 0 && !waitingFor(p, now))
    return { text: 'закончен', tone: 'green' };
  const first = myTasks(p, today)[0];
  const due = first ? dueLabel(first.due, today) : null;
  if (due && first && first.due <= today) return { text: `мой ход, ${due.text}`, tone: due.tone };
  const wait = waitingFor(p, now);
  if (wait) {
    const who = p.client ? `${p.client}: ` : '';
    return { text: `${who}ждём${wait.days > 0 ? ` ${wait.days} дн` : ''}`, tone: 'amber' };
  }
  const idle = daysBetween(isoOf(new Date(p.updated)), today);
  if (!due && idle >= IDLE_DAYS) return { text: `мой ход, стоит ${idle} дн`, tone: 'red' };
  return { text: due ? `мой ход, ${due.text}` : 'мой ход', tone: 'teal' };
}

/** Порядок на карте: горит, моё на сегодня, мой ход, ждём клиента. Внутри группы свежие первыми. */
export function byUrgency(projects: readonly IProject[], now = new Date()): IProject[] {
  const today = todayIso(now);
  const weight = (p: IProject): number => {
    const { tone } = turnOf(p, now);
    if (tone === 'red') return 0;
    const due = myTasks(p, today)[0]?.due;
    const order: TTone[] = ['teal', 'amber'];
    return tone === 'teal' && due === today ? 1 : 2 + order.indexOf(tone);
  };
  return projects
    .map((p) => ({ p, w: weight(p) }))
    .sort((a, b) => a.w - b.w || b.p.updated - a.p.updated)
    .map((x) => x.p);
}

export interface IMoney {
  total: number;
  got: number;
  left: number;
}
export function moneyOf(projects: readonly IProject[]): IMoney {
  let total = 0;
  let got = 0;
  for (const p of projects)
    for (const x of p.payments) {
      total += x.amount;
      if (x.paidAt !== null) got += x.amount;
    }
  return { total, got, left: total - got };
}

/** «12 500 ₽» с неразрывными пробелами: сумма не переносится по частям. */
export const rubles = (n: number): string =>
  `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}\u00a0₽`;

export const moneyLine = (p: IProject): string => {
  const { total, left } = moneyOf([p]);
  if (total === 0) return p.what;
  return left === 0 ? 'всё получено' : `осталось ${rubles(left)}`;
};

export type TPayState = 'paid' | 'wait' | 'ahead';
/** Состояние оплаты: получено, пора получать, ещё впереди. */
export const payState = (x: IPayment, reached: Set<string>): TPayState =>
  x.paidAt !== null ? 'paid' : inReach(x.stageId, reached) ? 'wait' : 'ahead';

export interface IStop {
  id: string;
  title: string;
  state: 'done' | 'now' | 'ahead';
  /** Место на дороге, проценты. */
  at: number;
  pay: TPayState | null;
}

/** Остановки дороги. even: равномерно (карточка), phases: внутри своей части (карта). */
export function roadStops(p: IProject, layout: 'even' | 'phases'): IStop[] {
  const cur = currentStage(p);
  const reached = reachedStages(p);
  // части идут только вперёд: этап «Подготовка» после «Запуска» остаётся в «Запуске»
  let phase = 0;
  const phaseOf = p.stages.map((s) => (phase = Math.max(phase, PHASES.indexOf(s.phase))));
  return p.stages.map((s, i) => {
    const part = phaseOf[i]!;
    const count = phaseOf.filter((x) => x === part).length;
    const order = i - phaseOf.indexOf(part);
    const pays = p.payments.filter((x) => x.stageId === s.id).map((x) => payState(x, reached));
    return {
      id: s.id,
      title: s.title,
      state: s.doneAt !== null ? 'done' : s.id === cur?.id ? 'now' : 'ahead',
      at:
        layout === 'phases'
          ? (part + (order + 1) / (count + 1)) * PHASE_WIDTH
          : p.stages.length > 1
            ? (i / (p.stages.length - 1)) * PERCENT
            : 0,
      pay: pays.find((x) => x !== 'paid') ?? pays[0] ?? null,
    };
  });
}

export interface ITaskRow {
  task: ITask;
  project: IProject | null;
}
export interface ITaskBuckets {
  now: ITaskRow[];
  later: ITaskRow[];
}

/** Мои дела из всех проектов и без них: что делать сейчас и что отложено на дату. */
export function taskBuckets(
  projects: readonly IProject[],
  loose: readonly ITask[],
  today = todayIso(),
): ITaskBuckets {
  const rows: ITaskRow[] = [
    ...projects.flatMap((project) => myTasks(project, today).map((task) => ({ task, project }))),
    ...loose.filter((t) => t.doneAt === null).map((task) => ({ task, project: null })),
  ].sort((a, b) => byDue(a.task, b.task));
  return {
    now: rows.filter((r) => r.task.due === '' || r.task.due <= today),
    later: rows.filter((r) => r.task.due > today),
  };
}

/** Дела для «Сегодня»: только со сроком сегодня или раньше. */
export const dueTasks = (
  projects: readonly IProject[],
  loose: readonly ITask[],
  today = todayIso(),
): ITaskRow[] => taskBuckets(projects, loose, today).now.filter((r) => r.task.due !== '');

/** Что не закрыто на этапе: об этом предупреждаем перед «Этап готов», но не запрещаем. */
export function unfinished(p: IProject, stage: IProjectStage): string[] {
  return [
    ...p.payments
      .filter((x) => x.stageId === stage.id && x.paidAt === null)
      .map((x) => `${x.title}, ${rubles(x.amount)}`),
    ...p.tasks.filter((t) => t.stageId === stage.id && t.doneAt === null).map((t) => t.title),
  ];
}

/** «пришло сегодня», «пришло 24 дек». */
export const cameLabel = (at: number, now = new Date()): string => {
  const iso = isoOf(new Date(at));
  const today = todayIso(now);
  if (iso === today) return 'сегодня';
  return iso === addDaysIso(today, -1) ? 'вчера' : dayShort(iso);
};

export const daysWord = (n: number): string => `${n} ${plural(n, 'день', 'дня', 'дней')}`;

export function matchProject(p: IProject, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || [p.name, p.client, p.what].some((v) => v.toLowerCase().includes(s));
}
export function matchTask(r: ITaskRow, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || [r.task.title, r.project?.name ?? ''].some((v) => v.toLowerCase().includes(s));
}
