import { beforeEach, describe, expect, it } from 'vitest';
import { createSession, createUser } from '../auth/store';
import { AUTH } from '../config/auth';
import { PROJECT_TRIGGERS, resetSchemaCache } from '../db/schema';
import type { IProject, ITask } from '../domain/project';
import app from '../index';
import { createTestDb } from '../testing/d1Shim';

const BASE = 'https://crm.test';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';

let db: D1Database;
let env: Record<string, unknown>;
let mine: string;
let other: string;

const req = (method: string, path: string, cookie: string, body?: unknown) =>
  app.request(
    `${BASE}${path}`,
    {
      method,
      headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  );
const ok = async <T>(r: Response | Promise<Response>): Promise<T> => {
  const res = await r;
  expect(res.status, await res.clone().text()).toBeLessThan(300);
  return (await res.json()) as T;
};
const person = async (login: string) => {
  const u = await createUser(db, { login, passwordHash: HASH, mustChange: false }, 1);
  return `${AUTH.COOKIE}=${await createSession(db, u!.id, 'test', Date.now())}`;
};
const list = (cookie: string) =>
  ok<{ items: IProject[]; tasks: ITask[] }>(req('GET', '/api/v2/projects', cookie));
const create = async (over: Record<string, unknown> = {}) =>
  (
    await ok<{ project: IProject }>(
      req('POST', '/api/v2/projects', mine, {
        name: 'Зерно',
        client: 'Али',
        template: 'bot',
        total: 25_000,
        startAt: 1,
        ...over,
      }),
    )
  ).project;
const version = async (cookie: string) =>
  (await ok<{ version: number }>(req('GET', '/api/v2/changes', cookie))).version;

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  env = { DB: db, CRM_PASSWORD: 'x', ASSETS: { fetch: async () => new Response('page') } };
  await app.request(`${BASE}/api/version`, {}, env);
  mine = await person('zaur');
  other = await person('ivan');
});

describe('проекты', () => {
  it('то, что ответил сервер, совпадает с тем, что легло в базу', async () => {
    const p = await create();
    expect((await list(mine)).items).toEqual([p]);
  });

  it('заметка: чужую правку не затирает, повтор той же проходит, старый вид запроса работает', async () => {
    const p = await create({ note: 'Начало' });
    const patch = (body: object) => req('PATCH', `/api/v2/projects/${p.id}`, mine, body);
    const note = async () => (await list(mine)).items[0]!.note;

    await ok(patch({ note: 'Начало\nМоё', noteWas: 'Начало' }));
    // ответ потерялся, человек нажал «Повторить»: спорить не о чем
    await ok(patch({ note: 'Начало\nМоё', noteWas: 'Начало' }));

    const res = await patch({ note: 'Другое', noteWas: 'Начало' });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: 'note_changed',
      details: { note: 'Начало\nМоё' },
    });
    expect(await note()).toBe('Начало\nМоё');

    await ok(patch({ note: '', noteWas: 'Начало\nМоё' }));
    expect(await note()).toBe('');
    await ok(patch({ name: 'Зерно 2' }));
    expect((await patch({ note: 'x'.repeat(5001), noteWas: '' })).status).toBe(422);
  });

  it('этап готов, правка этапов и возврат сохраняются', async () => {
    const p = await create();
    const path = `/api/v2/projects/${p.id}`;
    const done = await ok<{ project: IProject }>(
      req('POST', `${path}/stage-done`, mine, { stageId: p.stages[1]!.id }),
    );
    expect((await list(mine)).items[0]).toEqual(done.project);
    const stages = p.stages
      .filter((_, i) => i !== 1)
      .map(({ id, title, phase, goal }) => ({ id, title, phase, goal }));
    const cut = await ok<{ project: IProject }>(req('PUT', `${path}/stages`, mine, { stages }));
    expect(cut.project.stages).toHaveLength(p.stages.length - 1);
    expect((await list(mine)).items[0]).toEqual(cut.project);
    const { items } = await ok<{ items: { text: string }[] }>(req('GET', `${path}/history`, mine));
    expect(items.map((h) => h.text)).toContain('Этап готов: Предоплата. Дальше: ТЗ');
  });

  it('задача и оплата закрываются, проект возвращается свежим', async () => {
    const p = await create();
    const t = await ok<{ project: IProject }>(
      req('PATCH', `/api/v2/tasks/${p.tasks.at(-1)!.id}`, mine, { done: true, due: '2026-12-30' }),
    );
    expect(t.project.tasks.at(-1)).toMatchObject({ due: '2026-12-30' });
    expect(t.project.tasks.at(-1)!.doneAt).not.toBeNull();
    const x = await ok<{ project: IProject }>(
      req('PATCH', `/api/v2/payments/${p.payments[0]!.id}`, mine, { paid: true }),
    );
    expect(x.project.payments[0]!.paidAt).not.toBeNull();
  });

  it('задача без проекта живёт отдельно', async () => {
    const { task } = await ok<{ task: ITask }>(
      req('POST', '/api/v2/tasks', mine, { title: 'Позвонить в банк', due: '2026-12-25' }),
    );
    expect((await list(mine)).tasks).toEqual([task]);
    await ok(req('DELETE', `/api/v2/tasks/${task.id}`, mine));
    expect((await list(mine)).tasks).toEqual([]);
  });

  it('лид удалён: проект остаётся, привязка снята; проект удалён целиком', async () => {
    const { lead } = await ok<{ lead: { id: string } }>(
      req('POST', '/api/v2/leads', mine, { name: 'Кофейня' }),
    );
    const p = await create({ leadId: lead.id });
    expect(p.leadId).toBe(lead.id);
    await ok(req('POST', '/api/v2/leads/bulk', mine, { action: 'delete', ids: [lead.id] }));
    expect((await list(mine)).items[0]!.leadId).toBeNull();
    await ok(req('DELETE', `/api/v2/projects/${p.id}`, mine));
    for (const t of ['projects', 'project_stages', 'project_tasks', 'project_payments']) {
      const row = await db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>();
      expect(row!.n, t).toBe(0);
    }
  });

  it('плохие данные отклоняются', async () => {
    const bad = [
      { name: '', template: 'bot' },
      { name: 'x', template: 'нет' },
      { name: 'x', template: 'bot', total: -1 },
      { name: 'x', template: 'bot', due: 'завтра' },
      { name: 'x', template: 'bot', leadId: 'нет-такого' },
    ];
    for (const b of bad) expect((await req('POST', '/api/v2/projects', mine, b)).status).toBe(422);
  });
});

describe('чужие проекты', () => {
  it('другой человек не видит и не меняет ничего', async () => {
    const p = await create();
    const stageId = p.stages[1]!.id;
    expect(await list(other)).toEqual({ items: [], tasks: [] });
    const tries: [string, string, unknown?][] = [
      ['PATCH', `/api/v2/projects/${p.id}`, { name: 'Чужой' }],
      ['DELETE', `/api/v2/projects/${p.id}`],
      ['GET', `/api/v2/projects/${p.id}/history`],
      ['POST', `/api/v2/projects/${p.id}/stage-done`, { stageId }],
      ['POST', `/api/v2/projects/${p.id}/stage-reopen`, { stageId: p.stages[0]!.id }],
      [
        'PUT',
        `/api/v2/projects/${p.id}/stages`,
        { stages: [{ title: 'x', phase: 'work', goal: '' }] },
      ],
      ['POST', `/api/v2/projects/${p.id}/payments`, { title: 'x', amount: 1 }],
      ['POST', '/api/v2/tasks', { title: 'x', projectId: p.id }],
      ['PATCH', `/api/v2/tasks/${p.tasks[0]!.id}`, { done: true }],
      ['DELETE', `/api/v2/tasks/${p.tasks[0]!.id}`],
      ['PATCH', `/api/v2/payments/${p.payments[0]!.id}`, { paid: true }],
      ['DELETE', `/api/v2/payments/${p.payments[0]!.id}`],
    ];
    for (const [m, path, body] of tries)
      expect((await req(m, path, other, body)).status, `${m} ${path}`).toBe(404);
    expect((await list(mine)).items).toEqual([p]);
  });

  it('к чужому лиду проект не привязывается', async () => {
    const { lead } = await ok<{ lead: { id: string } }>(
      req('POST', '/api/v2/leads', other, { name: 'Чужой лид' }),
    );
    const r = await req('POST', '/api/v2/projects', mine, {
      name: 'x',
      template: 'site',
      leadId: lead.id,
    });
    expect(r.status).toBe(422);
  });
});

describe('живое обновление', () => {
  it('правка проекта поднимает версию только у хозяина', async () => {
    const [a, b] = [await version(mine), await version(other)];
    const p = await create();
    const afterCreate = await version(mine);
    expect(afterCreate).toBeGreaterThan(a);
    await ok(req('PATCH', `/api/v2/tasks/${p.tasks.at(-1)!.id}`, mine, { done: true }));
    expect(await version(mine)).toBeGreaterThan(afterCreate);
    expect(await version(other)).toBe(b);
  });

  it('миграция создаёт то же, что ensureSchema, и полностью откатывается', async () => {
    const moduleName = 'node:fs';
    const { readFileSync } = (await import(/* @vite-ignore */ moduleName)) as {
      readFileSync: (path: string, enc: 'utf8') => string;
    };
    const up = readFileSync('migrations/202612251220_projects.sql', 'utf8');
    const down = readFileSync('migrations/down/202612251220_projects.down.sql', 'utf8');
    const flat = (q: string) => q.replace(/\s+/g, ' ').replace(/;$/, '').trim();
    const { results } = await db
      .prepare(
        `SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL
         AND (name LIKE 'project%' OR name LIKE 'idx_project%' OR name LIKE 'trg_project%')
         AND tbl_name NOT IN ('project_accesses','project_renewals','project_files','project_file_parts')`,
      )
      .all<{ type: string; name: string; sql: string }>();
    expect(results.filter((r) => r.type === 'trigger')).toHaveLength(PROJECT_TRIGGERS.length);
    for (const r of results) {
      const sql = r.sql.replace(/^CREATE (TABLE|INDEX|TRIGGER) /, 'CREATE $1 IF NOT EXISTS ');
      expect(flat(up), r.name).toContain(flat(sql));
      expect(down).toContain(`DROP ${r.type.toUpperCase()} IF EXISTS ${r.name};`);
    }
  });
});
