import { Hono, type Context } from 'hono';
import { HTTP_STATUS } from '../../config/http';
import type { IProject } from '../../domain/project';
import type { TAppEnv } from '../../env';
import { HttpError, notFound } from '../../lib/http';
import { historyStamp } from '../../lib/time';
import type { IRepositories } from '../../repositories/types';
import {
  createPayment,
  createProject,
  createTask,
  finishStage,
  patchPayment,
  patchTask,
  reopenStage,
  replaceStages,
  rub,
} from '../../services/projectService';
import { syncClient } from '../../services/clients';
import { idSchema, parseBody, parseValue } from '../../validation/common';
import {
  paymentCreateSchema,
  paymentPatchSchema,
  projectCardSchema,
  projectCreateSchema,
  stageRefSchema,
  stagesSchema,
  taskCreateSchema,
  taskPatchSchema,
} from '../../validation/project';

/** Первые деньги делают лида клиентом, снятая отметка возвращает его в «Ждём оплату». */
const sync = (c: Context<TAppEnv>, before: IProject | null, after: IProject | null, now: number) =>
  syncClient(c.var.repos, before, after, { now, stamp: historyStamp(c.var.tz) });

const newId = () => crypto.randomUUID();

async function must(repos: IRepositories, id: string): Promise<IProject> {
  const p = await repos.projects.get(parseValue(idSchema, id));
  if (!p) throw notFound();
  return p;
}

async function checkLead(repos: IRepositories, leadId: string | null | undefined): Promise<void> {
  if (leadId && !(await repos.leads.exists(leadId))) {
    throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'validation', {
      fields: [{ path: 'leadId', message: 'Лид не найден' }],
    });
  }
}

/** Проекты: дорога из этапов, деньги, история. */
export const projectsV2 = new Hono<TAppEnv>()
  .get('/', async (c) => {
    const { projects } = c.var.repos;
    const [items, tasks] = await Promise.all([projects.list(), projects.looseTasks(Date.now())]);
    return c.json({ items, tasks });
  })

  .post('/', async (c) => {
    const input = await parseBody(c, projectCreateSchema);
    const { repos } = c.var;
    await checkLead(repos, input.leadId);
    const now = Date.now();
    const change = createProject(input, input.leadId ?? null, now, newId);
    await repos.projects.save(change.project, change.history, historyStamp(c.var.tz));
    await sync(c, null, change.project, now);
    return c.json({ project: change.project }, HTTP_STATUS.CREATED);
  })

  .patch('/:id', async (c) => {
    const { noteWas, ...patch } = await parseBody(c, projectCardSchema);
    const { repos } = c.var;
    const p = await must(repos, c.req.param('id'));
    // пока человек писал, заметку поменяла нейросеть или другое устройство: молча не затираем.
    // Тот же текст пришёл второй раз (первый ответ потерялся): спорить не о чем
    const note = p.note.trim();
    if (noteWas !== undefined && note !== noteWas && note !== patch.note)
      throw new HttpError(HTTP_STATUS.CONFLICT, 'note_changed', { note });
    await checkLead(repos, patch.leadId);
    const now = Date.now();
    const project: IProject = { ...p, ...patch, updated: now };
    await repos.projects.saveCard(project, [], '');
    // проект с деньгами привязали к другому лиду: теперь клиент он
    if (project.leadId !== p.leadId) await sync(c, null, project, now);
    return c.json({ project });
  })

  .delete('/:id', async (c) => {
    const { repos } = c.var;
    const p = await must(repos, c.req.param('id'));
    await repos.projects.delete(p.id);
    return c.json({ ok: true });
  })

  .get('/:id/history', async (c) => {
    const { repos } = c.var;
    const p = await must(repos, c.req.param('id'));
    return c.json({ items: await repos.projects.history(p.id) });
  })

  .post('/:id/stage-done', async (c) => {
    const { stageId } = await parseBody(c, stageRefSchema);
    const { repos } = c.var;
    const p = await must(repos, c.req.param('id'));
    const change = finishStage(p, stageId, Date.now());
    if (change) await repos.projects.save(change.project, change.history, historyStamp(c.var.tz));
    return c.json({ project: change?.project ?? p });
  })

  .post('/:id/stage-reopen', async (c) => {
    const { stageId } = await parseBody(c, stageRefSchema);
    const { repos } = c.var;
    const p = await must(repos, c.req.param('id'));
    const change = reopenStage(p, stageId, Date.now());
    if (change) await repos.projects.save(change.project, change.history, historyStamp(c.var.tz));
    return c.json({ project: change?.project ?? p });
  })

  .put('/:id/stages', async (c) => {
    const { stages } = await parseBody(c, stagesSchema);
    const { repos } = c.var;
    const p = await must(repos, c.req.param('id'));
    const change = replaceStages(p, stages, Date.now(), newId);
    await repos.projects.save(
      change.project,
      change.history,
      historyStamp(c.var.tz),
      change.removedStages,
    );
    return c.json({ project: change.project });
  })

  .post('/:id/payments', async (c) => {
    const input = await parseBody(c, paymentCreateSchema);
    const { repos } = c.var;
    const p = await must(repos, c.req.param('id'));
    const now = Date.now();
    const { payment, history } = createPayment(input, p, now, newId);
    await repos.projects.savePayment(payment, history, historyStamp(c.var.tz), now);
    const project = await repos.projects.get(p.id);
    await sync(c, p, project, now);
    return c.json({ project }, HTTP_STATUS.CREATED);
  });

/** Задачи: внутри проекта или сами по себе. Ответ несёт проект целиком, если задача из проекта. */
export const tasksV2 = new Hono<TAppEnv>()
  .post('/', async (c) => {
    const input = await parseBody(c, taskCreateSchema);
    const { repos } = c.var;
    const p = input.projectId ? await must(repos, input.projectId) : null;
    const now = Date.now();
    const task = createTask(input, p, now, newId);
    await repos.projects.saveTask(task, [], '', now);
    return c.json(
      { task, project: p ? await repos.projects.get(p.id) : null },
      HTTP_STATUS.CREATED,
    );
  })

  .patch('/:id', async (c) => {
    const patch = await parseBody(c, taskPatchSchema);
    const { projects } = c.var.repos;
    const current = await projects.getTask(parseValue(idSchema, c.req.param('id')));
    if (!current) throw notFound();
    const p = current.projectId ? await projects.get(current.projectId) : null;
    const now = Date.now();
    const { task, history } = patchTask(current, patch, p, now);
    await projects.saveTask(task, history, historyStamp(c.var.tz), now);
    return c.json({ task, project: p ? await projects.get(p.id) : null });
  })

  .delete('/:id', async (c) => {
    const { projects } = c.var.repos;
    const task = await projects.getTask(parseValue(idSchema, c.req.param('id')));
    if (!task) throw notFound();
    await projects.deleteTask(task, Date.now());
    return c.json({
      ok: true,
      project: task.projectId ? await projects.get(task.projectId) : null,
    });
  });

/** Оплаты проекта: отметить «получено», поправить сумму, убрать. */
export const paymentsV2 = new Hono<TAppEnv>()
  .patch('/:id', async (c) => {
    const patch = await parseBody(c, paymentPatchSchema);
    const { repos } = c.var;
    const current = await repos.projects.getPayment(parseValue(idSchema, c.req.param('id')));
    if (!current) throw notFound();
    const p = await must(repos, current.projectId);
    const now = Date.now();
    const { payment, history } = patchPayment(current, patch, p, now);
    await repos.projects.savePayment(payment, history, historyStamp(c.var.tz), now);
    const project = await repos.projects.get(p.id);
    await sync(c, p, project, now);
    return c.json({ project });
  })

  .delete('/:id', async (c) => {
    const { repos } = c.var;
    const x = await repos.projects.getPayment(parseValue(idSchema, c.req.param('id')));
    if (!x) throw notFound();
    const text = `Оплата убрана: ${x.title}, ${rub(x.amount)}`;
    const now = Date.now();
    const p = await must(repos, x.projectId);
    await repos.projects.deletePayment(x, [text], historyStamp(c.var.tz), now);
    const project = await repos.projects.get(p.id);
    await sync(c, p, project, now);
    return c.json({ project });
  });
