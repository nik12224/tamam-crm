import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FUNNEL } from '../domain/funnel';
import { createAiToken, listAiLog } from '../auth/aiStore';
import { createUser } from '../auth/store';
import { AI_PRESETS, type TAiPermission } from '../config/ai';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import app from '../index';
import { createD1Repositories } from '../repositories/d1';
import { createTestDb } from '../testing/d1Shim';
import { aiProjectCreateSchema } from '../validation/aiProject';
import { getLead, type IAiContext } from './aiActions';
import { handleRpc } from './aiMcp';
import { buildOpenApi } from './aiOpenApi';
import {
  addPayment,
  addTask,
  createProjectAi,
  getProject,
  listProjects,
  listTasks,
  moveProjectStage,
  setProjectStages,
  updatePayment,
  updateProject,
  updateTask,
} from './aiProjects';
import { createLead } from './leadService';

const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const NOW = 1_800_000_000_000;
/** Пределы ChatGPT для своих действий. */
const GPT = { SUMMARY: 300, OPERATIONS: 30 };

let db: D1Database;
let me: string;
let other: string;
let key = '';

async function context(perms: readonly TAiPermission[], ownerId = me): Promise<IAiContext> {
  const { record, token } = await createAiToken(
    db,
    { ownerId, name: 'Claude', kind: 'claude', permissions: perms },
    NOW,
  );
  key = token;
  return { db, repos: createD1Repositories(db, ownerId), tz: 'UTC', token: record };
}
const plan = (over: Record<string, unknown> = {}) =>
  aiProjectCreateSchema.parse({
    name: 'Бот для школы',
    client: 'Али',
    leadId: 'l1',
    currentStage: 2,
    stages: [
      { title: 'Договориться', phase: 'prep', tasks: [{ title: 'Отправить цену' }] },
      {
        title: 'Предоплата',
        phase: 'prep',
        goal: 'пришли деньги',
        tasks: [
          { title: 'Отправить реквизиты', due: '2020-01-01' },
          { title: 'Прислать цены', who: 'client' },
          { title: 'Уже сделали', done: true },
        ],
        payments: [{ title: 'Предоплата', amount: 12_500 }],
      },
      {
        title: 'Запуск',
        phase: 'launch',
        tasks: [{ title: 'Включить бота' }],
        payments: [{ title: 'Остаток', amount: 12_500 }],
      },
    ],
    ...over,
  });
const code = (c: string) => expect.objectContaining({ code: c });

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  await ensureSchema(db);
  const user = async (login: string) =>
    (await createUser(db, { login, passwordHash: HASH, mustChange: false }, NOW))!.id;
  me = await user('zaur');
  other = await user('ivan');
  await createD1Repositories(db, me).leads.create(
    createLead(
      'l1',
      { name: 'Школа' },
      { now: NOW, stamp: '16.12.2026 10:00', stages: DEFAULT_FUNNEL },
    ),
  );
});

describe('нейросеть и проекты', () => {
  it('заводит проект целиком: свои этапы, задачи и оплаты', async () => {
    const ctx = await context(AI_PRESETS.helper);
    const { project } = await createProjectAi(ctx, plan());
    expect(project.stage).toMatchObject({ number: 2, of: 3, title: 'Предоплата' });
    expect(project.money).toEqual({ total: 25_000, received: 0, left: 25_000 });
    expect(project.waitingForClient).toEqual(['Предоплата, 12 500 ₽', 'Прислать цены']);
    expect(project.myTasks.map((t) => t.title)).toEqual(['Отправить реквизиты']);
    expect(project.stages.map((s) => s.state)).toEqual(['done', 'current', 'ahead']);
    // человек видит в CRM то же самое, а в истории стоит, кто это сделал
    const saved = await getProject(ctx, project.id);
    expect(saved.project).toEqual(project);
    expect(saved.history[0]!.text).toBe('Проект создан: 25 000 ₽ (ИИ: Claude)');
    expect((await listAiLog(db, me))[0]).toMatchObject({ action: 'project', leadId: 'l1' });
  });

  it('второй проект того же лида не создаёт без подтверждения', async () => {
    const ctx = await context(AI_PRESETS.helper);
    await createProjectAi(ctx, plan());
    await expect(createProjectAi(ctx, plan({ name: 'Другой' }))).rejects.toEqual(code('duplicate'));
    await expect(createProjectAi(ctx, plan({ leadId: null }))).rejects.toEqual(code('duplicate'));
    await createProjectAi(ctx, plan({ name: 'Другой', allowDuplicate: true }));
    expect((await listProjects(ctx, {})).total).toBe(2);
    expect((await listProjects(ctx, { q: 'друг' })).total).toBe(1);
    expect((await listProjects(ctx, { status: 'done' })).total).toBe(0);
  });

  it('по заготовке: сумма делится пополам', async () => {
    const ctx = await context(AI_PRESETS.helper);
    const input = aiProjectCreateSchema.parse({ name: 'Сайт', template: 'site', total: 40_000 });
    const { project } = await createProjectAi(ctx, input);
    expect(project.money.total).toBe(40_000);
    expect(project.stage?.number).toBe(1);
    const bad = [
      { name: 'Без этапов' },
      { ...input, stages: plan().stages },
      { name: 'Сумма мимо этапов', total: 5, stages: plan().stages },
    ];
    for (const b of bad) expect(aiProjectCreateSchema.safeParse(b).success).toBe(false);
  });

  it('ведёт задачи, этапы и деньги', async () => {
    const ctx = await context(AI_PRESETS.helper);
    const { project } = await createProjectAi(ctx, plan());
    const [first, second, third] = project.stages;
    await updateTask(ctx, project.myTasks[0]!.id, { done: true });
    const paid = await updatePayment(ctx, second!.payments[0]!.id, { paid: true });
    expect(paid.project.money.left).toBe(12_500);
    // первые деньги: лид стал клиентом, в истории видно, кто отметил
    const { lead, history: said } = await getLead(ctx, 'l1');
    expect(lead).toMatchObject({ stage: 'paid', stageLabel: 'Клиент', client: true });
    expect(said.at(-1)?.text).toBe('Первая оплата получена: теперь это клиент (ИИ: Claude)');
    await expect(
      moveProjectStage(ctx, project.id, { stageId: third!.id, done: true }),
    ).rejects.toEqual(code('wrong_stage'));
    const moved = await moveProjectStage(ctx, project.id, { stageId: second!.id, done: true });
    expect(moved.project.stage?.title).toBe('Запуск');
    // незакрытое с прошлого этапа не пропало
    expect(moved.project.waitingForClient).toEqual(['Остаток, 12 500 ₽', 'Прислать цены']);
    const back = await moveProjectStage(ctx, project.id, { stageId: first!.id, done: false });
    expect(back.project.stage?.number).toBe(1);
    expect(
      (await addPayment(ctx, project.id, { title: 'Доработка', amount: 100 })).project.money,
    ).toMatchObject({ total: 25_100 });
    await updateProject(ctx, project.id, { due: '2027-02-01' });
    const { project: end, history } = await getProject(ctx, project.id);
    expect(end.due).toBe('2027-02-01');
    expect(history.every((h) => h.text.endsWith('(ИИ: Claude)'))).toBe(true);
  });

  it('этап убрать не может, добавить и переставить может', async () => {
    const ctx = await context(AI_PRESETS.full);
    const { project } = await createProjectAi(ctx, plan());
    const all = project.stages.map(({ id, title, phase }) => ({ id, title, phase, goal: '' }));
    await expect(setProjectStages(ctx, project.id, all.slice(1))).rejects.toEqual(
      code('validation'),
    );
    const added = { title: 'Реклама', phase: 'launch' as const, goal: '' };
    const res = await setProjectStages(ctx, project.id, [...all, added]);
    expect(res.project.stages.map((s) => s.title)).toContain('Реклама');
  });

  it('задачи: сначала текущие, просроченные отмечены, без проекта тоже видны', async () => {
    const ctx = await context(AI_PRESETS.helper);
    const { project } = await createProjectAi(ctx, plan());
    await addTask(ctx, { title: 'Продлить домен', due: '2999-01-01' });
    await addTask(ctx, { title: 'Позвонить', projectId: project.id });
    const { items } = await listTasks(ctx, {});
    const view = Object.fromEntries(items.map((t) => [t.title, `${t.when} ${t.overdue}`]));
    expect(view).toEqual({
      'Отправить реквизиты': 'now true',
      'Прислать цены': 'now false',
      Позвонить: 'now false',
      'Включить бота': 'later false',
      'Продлить домен': 'later false',
    });
    expect((await listTasks(ctx, { projectId: project.id })).total).toBe(4);
    await expect(
      addTask(ctx, { title: 'x', projectId: project.id, stageId: 'чужой' }),
    ).rejects.toEqual(code('validation'));
  });

  it('«Только смотреть» ничего не меняет', async () => {
    const { project } = await createProjectAi(await context(AI_PRESETS.helper), plan());
    const ctx = await context(AI_PRESETS.viewer);
    expect((await listProjects(ctx, {})).total).toBe(1);
    const task = project.myTasks[0]!.id;
    const pay = project.stages[1]!.payments[0]!.id;
    const denied = [
      () => createProjectAi(ctx, plan()),
      () => addTask(ctx, { title: 'x' }),
      () => updateTask(ctx, task, { done: true }),
      () => updateProject(ctx, project.id, { note: 'x' }),
      () => moveProjectStage(ctx, project.id, { stageId: project.stages[1]!.id, done: true }),
      () => setProjectStages(ctx, project.id, []),
      () => addPayment(ctx, project.id, { title: 'x', amount: 1 }),
      () => updatePayment(ctx, pay, { paid: true }),
    ];
    for (const run of denied) await expect(run()).rejects.toEqual(code('no_permission'));
    const writer = await context(['create', 'edit']);
    for (const run of [
      () => listProjects(writer, {}),
      () => getProject(writer, project.id),
      () => listTasks(writer, {}),
    ])
      await expect(run()).rejects.toEqual(code('no_permission'));
  });

  it('чужие проекты, задачи и оплаты недоступны', async () => {
    const { project } = await createProjectAi(await context(AI_PRESETS.full), plan());
    const ctx = await context(AI_PRESETS.full, other);
    expect((await listProjects(ctx, {})).total).toBe(0);
    expect((await listTasks(ctx, {})).total).toBe(0);
    for (const run of [
      () => getProject(ctx, project.id),
      () => updateProject(ctx, project.id, { note: 'x' }),
      () => addTask(ctx, { title: 'x', projectId: project.id }),
      () => updateTask(ctx, project.myTasks[0]!.id, { done: true }),
      () => updatePayment(ctx, project.stages[1]!.payments[0]!.id, { paid: true }),
      () => addPayment(ctx, project.id, { title: 'x', amount: 1 }),
      () => createProjectAi(ctx, plan()), // лид чужой
    ])
      await expect(run()).rejects.toEqual(code('not_found'));
  });
});

describe('проекты через MCP и REST', () => {
  const call = async (ctx: IAiContext, name: string, args: object) => {
    const res = (await handleRpc(ctx, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    })) as { result: { content: { text: string }[]; isError?: boolean } };
    return { error: res.result.isError ?? false, text: res.result.content[0]!.text };
  };

  it('MCP: создать, найти, отметить; понятная ошибка про проект', async () => {
    const ctx = await context(AI_PRESETS.helper);
    const made = await call(ctx, 'create_project', plan());
    expect(made.error, made.text).toBe(false);
    const { project } = JSON.parse(made.text) as { project: { id: string } };
    expect((await call(ctx, 'get_project', { id: project.id })).error).toBe(false);
    const task = await call(ctx, 'add_task', { title: 'Дело', projectId: project.id });
    const { id } = (JSON.parse(task.text) as { task: { id: string } }).task;
    expect(JSON.parse((await call(ctx, 'update_task', { id, done: true })).text)).toMatchObject({
      task: { done: true },
    });
    const miss = await call(ctx, 'get_project', { id: 'нет-такого' });
    expect(miss).toMatchObject({ error: true, text: expect.stringContaining('list_projects') });
  });

  it('REST: те же действия по ключу, без ключа 401', async () => {
    await context(AI_PRESETS.helper);
    const env = { DB: db, CRM_PASSWORD: 'x', ASSETS: { fetch: async () => new Response('') } };
    const req = (method: string, path: string, body?: object, auth = `Bearer ${key}`) =>
      app.request(
        `https://crm.test/api/ai${path}`,
        {
          method,
          headers: { 'Content-Type': 'application/json', Authorization: auth },
          ...(body ? { body: JSON.stringify(body) } : {}),
        },
        env,
      );
    expect((await req('GET', '/projects', undefined, '')).status).toBe(401);
    const made = await req('POST', '/projects', plan());
    expect(made.status, await made.clone().text()).toBe(201);
    const { project } = (await made.json()) as {
      project: { id: string; stages: { id: string }[] };
    };
    const stageId = project.stages[1]!.id;
    const done = await req('POST', `/projects/${project.id}/stage`, { stageId, done: true });
    expect(done.status).toBe(200);
    expect((await req('GET', `/tasks?projectId=${project.id}`)).status).toBe(200);
    expect((await req('DELETE', `/projects/${project.id}`)).status).toBe(404);
  });

  it('описание OpenAPI влезает в пределы ChatGPT', () => {
    const { paths } = buildOpenApi('https://crm.test') as {
      paths: Record<string, Record<string, { summary: string; operationId: string }>>;
    };
    const ops = Object.values(paths).flatMap((p) => Object.values(p));
    expect(ops.length).toBeLessThanOrEqual(GPT.OPERATIONS);
    expect(new Set(ops.map((o) => o.operationId)).size).toBe(ops.length);
    for (const o of ops) expect(o.summary.length, o.operationId).toBeLessThanOrEqual(GPT.SUMMARY);
    expect(Object.keys(paths['/api/ai/projects']!)).toEqual(['get', 'post']);
  });
});
