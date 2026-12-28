/**
 * Проекты и задачи для нейросети. Права те же, что у лидов: read смотрит, create заводит,
 * edit меняет. Удаления нет: убрать этап, задачу или оплату может только человек.
 */
import { HTTP_STATUS } from '../config/http';
import {
  currentStage,
  PHASE_LABELS,
  type IPayment,
  type IProject,
  type IProjectStage,
  type ITask,
} from '../domain/project';
import { HttpError } from '../lib/http';
import { historyStamp, isoDay } from '../lib/time';
import type { TAiProjectCreateInput, TAiProjectQuery } from '../validation/aiProject';
import type {
  TPaymentCreateInput,
  TPaymentPatchInput,
  TProjectPatchInput,
  TStageInput,
  TTaskCreateInput,
  TTaskPatchInput,
} from '../validation/project';
import { log, need, tag, type IAiContext } from './aiActions';
import {
  buildProject,
  createPayment,
  createProject,
  createTask,
  finishStage,
  patchPayment,
  patchTask,
  reopenStage,
  replaceStages,
  rub,
} from './projectService';
import { syncClient } from './clients';

const newId = () => crypto.randomUUID();
const sync = (ctx: IAiContext, before: IProject | null, after: IProject | null, now: number) =>
  syncClient(ctx.repos, before, after, { now, stamp: historyStamp(ctx.tz) }, tag(ctx));
const signed = (ctx: IAiContext, lines: readonly string[]) => lines.map((t) => `${t}${tag(ctx)}`);

const fail = (status: HttpError['status'], code: string, message: string, extra: object = {}) =>
  new HttpError(status, code, { ...extra, message });
const noProject = () =>
  fail(HTTP_STATUS.NOT_FOUND, 'not_found', 'Проект не найден. Проверьте id через list_projects.');

async function must(ctx: IAiContext, id: string): Promise<IProject> {
  const p = await ctx.repos.projects.get(id);
  if (!p) throw noProject();
  return p;
}

async function checkLead(ctx: IAiContext, leadId: string | null | undefined): Promise<void> {
  if (leadId && !(await ctx.repos.leads.exists(leadId)))
    throw fail(HTTP_STATUS.NOT_FOUND, 'not_found', 'Лид не найден. Проверьте id через list_leads.');
}

/** Чужой или старый номер этапа: лучше сказать, чем молча положить задачу на текущий. */
function checkStage(p: IProject, stageId: string | null | undefined): void {
  if (stageId && !p.stages.some((s) => s.id === stageId))
    throw fail(
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
      'validation',
      'Такого этапа в проекте нет. Номера этапов отдаёт get_project.',
    );
}

/** До этого этапа проект уже дошёл: дела и оплаты на нём актуальны сейчас. */
const reached = (p: IProject, stageId: string | null): boolean => {
  const now = currentStage(p);
  const stage = p.stages.find((s) => s.id === stageId);
  return !now || !stage || stage.pos <= now.pos;
};

const toAiTask = (t: ITask) => ({
  id: t.id,
  title: t.title,
  who: t.who,
  due: t.due,
  done: t.doneAt !== null,
});
const toAiPayment = (x: IPayment) => ({
  id: x.id,
  title: x.title,
  amount: x.amount,
  paid: x.paidAt !== null,
});

/** Проект коротко: где сейчас, чего ждём от клиента, что за мной и сколько осталось получить. */
export function briefProject(p: IProject) {
  const now = currentStage(p);
  const open = p.tasks.filter((t) => t.doneAt === null && reached(p, t.stageId));
  const sum = (list: readonly IPayment[]) => list.reduce((s, x) => s + x.amount, 0);
  const total = sum(p.payments);
  const received = sum(p.payments.filter((x) => x.paidAt !== null));
  return {
    id: p.id,
    leadId: p.leadId,
    name: p.name,
    client: p.client,
    what: p.what,
    due: p.due,
    note: p.note,
    finished: now === null,
    stage: now && {
      id: now.id,
      number: now.pos + 1,
      of: p.stages.length,
      title: now.title,
      doneWhen: now.goal,
    },
    money: { total, received, left: total - received },
    waitingForClient: [
      ...p.payments
        .filter((x) => x.paidAt === null && reached(p, x.stageId))
        .map((x) => `${x.title}, ${rub(x.amount)}`),
      ...open.filter((t) => t.who === 'client').map((t) => t.title),
    ],
    myTasks: open.filter((t) => t.who === 'me').map(toAiTask),
  };
}

function fullProject(p: IProject, tz: string) {
  const now = currentStage(p);
  const state = (s: IProjectStage) =>
    s.doneAt !== null ? 'done' : s.id === now?.id ? 'current' : 'ahead';
  return {
    ...briefProject(p),
    stages: p.stages.map((s) => ({
      id: s.id,
      number: s.pos + 1,
      title: s.title,
      phase: s.phase,
      phaseLabel: PHASE_LABELS[s.phase],
      doneWhen: s.goal,
      state: state(s),
      doneOn: s.doneAt === null ? '' : isoDay(tz, s.doneAt),
      tasks: p.tasks.filter((t) => t.stageId === s.id).map(toAiTask),
      payments: p.payments.filter((x) => x.stageId === s.id).map(toAiPayment),
    })),
  };
}

export async function listProjects(ctx: IAiContext, q: TAiProjectQuery) {
  need(ctx, 'read');
  const needle = q.q?.toLowerCase();
  const status = q.status ?? 'all';
  const items = (await ctx.repos.projects.list())
    .filter((p) => !q.leadId || p.leadId === q.leadId)
    .filter((p) => status === 'all' || (currentStage(p) === null) === (status === 'done'))
    .filter(
      (p) => !needle || [p.name, p.client, p.what].some((v) => v.toLowerCase().includes(needle)),
    )
    .map(briefProject);
  return { items, total: items.length };
}

export async function getProject(ctx: IAiContext, id: string) {
  need(ctx, 'read');
  const p = await must(ctx, id);
  return { project: fullProject(p, ctx.tz), history: await ctx.repos.projects.history(id) };
}

/** Незакрытые задачи всех проектов и задачи без проекта. */
export async function listTasks(ctx: IAiContext, q: { projectId?: string | undefined }) {
  need(ctx, 'read');
  const now = Date.now();
  const today = isoDay(ctx.tz, now);
  const [projects, loose] = await Promise.all([
    q.projectId ? must(ctx, q.projectId).then((p) => [p]) : ctx.repos.projects.list(),
    q.projectId ? [] : ctx.repos.projects.looseTasks(now),
  ]);
  const row = (t: ITask, p: IProject | null) => ({
    ...toAiTask(t),
    overdue: t.due !== '' && t.due < today,
    // срок наступил или дело текущего этапа без даты: делать сейчас
    when: t.due
      ? t.due <= today
        ? 'now'
        : 'later'
      : !p || reached(p, t.stageId)
        ? 'now'
        : 'later',
    projectId: p?.id ?? null,
    project: p?.name ?? '',
    stage: p?.stages.find((s) => s.id === t.stageId)?.title ?? '',
  });
  const items = [
    ...projects.flatMap((p) => p.tasks.map((t) => row(t, p))),
    ...loose.map((t) => row(t, null)),
  ].filter((t) => !t.done);
  return { today, items, total: items.length };
}

export async function createProjectAi(ctx: IAiContext, input: TAiProjectCreateInput) {
  need(ctx, 'create');
  await checkLead(ctx, input.leadId);
  const { stages, currentStage: at, allowDuplicate, template, ...rest } = input;
  if (!allowDuplicate) {
    const same = (await ctx.repos.projects.list()).find(
      (p) =>
        currentStage(p) &&
        ((input.leadId && p.leadId === input.leadId) ||
          p.name.toLowerCase() === input.name.toLowerCase()),
    );
    if (same)
      throw fail(
        HTTP_STATUS.CONFLICT,
        'duplicate',
        `Такой проект уже идёт: «${same.name}» (id ${same.id}). Работайте с ним. Второй создавайте, только если человек подтвердил (allowDuplicate).`,
        { project: briefProject(same) },
      );
  }
  const now = Date.now();
  const leadId = input.leadId ?? null;
  const startAt = (at ?? 1) - 1;
  const change = stages
    ? buildProject(rest, stages, startAt, leadId, now, newId)
    : createProject({ ...rest, template: template ?? 'custom', startAt }, leadId, now, newId);
  await ctx.repos.projects.save(change.project, signed(ctx, change.history), historyStamp(ctx.tz));
  await sync(ctx, null, change.project, now);
  await log(ctx, 'project', leadId ?? '', `Создан проект «${change.project.name}»`);
  return { project: fullProject(change.project, ctx.tz) };
}

export async function updateProject(ctx: IAiContext, id: string, patch: TProjectPatchInput) {
  need(ctx, 'edit');
  const p = await must(ctx, id);
  await checkLead(ctx, patch.leadId);
  const now = Date.now();
  const project: IProject = { ...p, ...patch, updated: now };
  await ctx.repos.projects.saveCard(
    project,
    signed(ctx, ['Данные проекта изменены']),
    historyStamp(ctx.tz),
  );
  if (project.leadId !== p.leadId) await sync(ctx, null, project, now);
  await log(ctx, 'project', project.leadId ?? '', `Изменён проект «${project.name}»`);
  return { project: briefProject(project) };
}

export async function setProjectStages(
  ctx: IAiContext,
  id: string,
  stages: readonly TStageInput[],
) {
  need(ctx, 'edit');
  const p = await must(ctx, id);
  const kept = new Set(stages.map((s) => s.id));
  const lost = p.stages.filter((s) => !kept.has(s.id));
  if (lost.length > 0)
    throw fail(
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
      'validation',
      `Убирать этапы может только человек. Передайте все прежние этапы с их id, не хватает: ${lost.map((s) => s.title).join(', ')}.`,
    );
  for (const s of stages) checkStage(p, s.id);
  const change = replaceStages(p, stages, Date.now(), newId);
  await ctx.repos.projects.save(change.project, signed(ctx, change.history), historyStamp(ctx.tz));
  await log(ctx, 'project', p.leadId ?? '', `Этапы изменены: «${p.name}»`);
  return { project: fullProject(change.project, ctx.tz) };
}

export async function moveProjectStage(
  ctx: IAiContext,
  id: string,
  input: { stageId: string; done: boolean },
) {
  need(ctx, 'edit');
  const p = await must(ctx, id);
  checkStage(p, input.stageId);
  const now = Date.now();
  const change = input.done
    ? finishStage(p, input.stageId, now)
    : reopenStage(p, input.stageId, now);
  if (!change)
    throw fail(
      HTTP_STATUS.CONFLICT,
      'wrong_stage',
      input.done
        ? `Закрыть можно только текущий этап: ${currentStage(p)?.title ?? 'проект уже закончен'}.`
        : 'Вернуться можно только на пройденный этап.',
    );
  await ctx.repos.projects.save(change.project, signed(ctx, change.history), historyStamp(ctx.tz));
  await log(ctx, 'project', p.leadId ?? '', `«${p.name}»: ${change.history.join('; ')}`);
  return { project: briefProject(change.project) };
}

export async function addTask(ctx: IAiContext, input: TTaskCreateInput) {
  need(ctx, 'create');
  const p = input.projectId ? await must(ctx, input.projectId) : null;
  if (p) checkStage(p, input.stageId);
  const now = Date.now();
  const task = createTask(input, p, now, newId);
  const text = `Новая задача: ${task.title}`;
  await ctx.repos.projects.saveTask(task, p ? signed(ctx, [text]) : [], historyStamp(ctx.tz), now);
  await log(ctx, 'task', p?.leadId ?? '', p ? `${text} («${p.name}»)` : text);
  return { task: { ...toAiTask(task), projectId: task.projectId, stageId: task.stageId } };
}

export async function updateTask(ctx: IAiContext, id: string, patch: TTaskPatchInput) {
  need(ctx, 'edit');
  const current = await ctx.repos.projects.getTask(id);
  if (!current)
    throw fail(
      HTTP_STATUS.NOT_FOUND,
      'not_found',
      'Задача не найдена. Проверьте id через list_tasks.',
    );
  const p = current.projectId ? await ctx.repos.projects.get(current.projectId) : null;
  if (p) checkStage(p, patch.stageId);
  const now = Date.now();
  const { task, history } = patchTask(current, patch, p, now);
  const lines = history.length > 0 ? history : [`Задача изменена: ${task.title}`];
  await ctx.repos.projects.saveTask(task, p ? signed(ctx, lines) : [], historyStamp(ctx.tz), now);
  await log(ctx, 'task', p?.leadId ?? '', `${lines.join('; ')}${p ? ` («${p.name}»)` : ''}`);
  return { task: { ...toAiTask(task), projectId: task.projectId, stageId: task.stageId } };
}

export async function addPayment(ctx: IAiContext, id: string, input: TPaymentCreateInput) {
  need(ctx, 'edit');
  const p = await must(ctx, id);
  checkStage(p, input.stageId);
  const now = Date.now();
  const { payment, history } = createPayment(input, p, now, newId);
  await ctx.repos.projects.savePayment(payment, signed(ctx, history), historyStamp(ctx.tz), now);
  const project = await must(ctx, id);
  await sync(ctx, p, project, now);
  await log(ctx, 'payment', p.leadId ?? '', `${history.join('; ')} («${p.name}»)`);
  return { payment: toAiPayment(payment), project: briefProject(project) };
}

export async function updatePayment(ctx: IAiContext, id: string, patch: TPaymentPatchInput) {
  need(ctx, 'edit');
  const current = await ctx.repos.projects.getPayment(id);
  if (!current)
    throw fail(
      HTTP_STATUS.NOT_FOUND,
      'not_found',
      'Оплата не найдена. Проверьте id через get_project.',
    );
  const p = await must(ctx, current.projectId);
  checkStage(p, patch.stageId);
  const now = Date.now();
  const { payment, history } = patchPayment(current, patch, p, now);
  const lines = history.length > 0 ? history : [`Оплата изменена: ${payment.title}`];
  await ctx.repos.projects.savePayment(payment, signed(ctx, lines), historyStamp(ctx.tz), now);
  const project = await must(ctx, p.id);
  await sync(ctx, p, project, now);
  await log(ctx, 'payment', p.leadId ?? '', `${lines.join('; ')} («${p.name}»)`);
  return { payment: toAiPayment(payment), project: briefProject(project) };
}
