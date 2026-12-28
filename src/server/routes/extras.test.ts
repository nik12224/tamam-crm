import { beforeEach, describe, expect, it } from 'vitest';
import { createSession, createUser } from '../auth/store';
import { AUTH } from '../config/auth';
import { base64Length, FILE_PART_BYTES, MAX_FILE_BYTES, OWNER_FILES_BYTES } from '../config/extras';
import { EXTRAS_TRIGGERS, resetSchemaCache } from '../db/schema';
import type { IProject } from '../domain/project';
import {
  nextDue,
  type IAccess,
  type IProjectExtras,
  type IProjectFile,
  type IRenewal,
} from '../domain/projectExtras';
import app from '../index';
import { createTestDb } from '../testing/d1Shim';

const BASE = 'https://crm.test';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const SECRET = 'Пароль-от-хостинга 1!';
const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));

let db: D1Database;
let env: Record<string, unknown>;
let mine: string;
let other: string;
let project: IProject;

const raw = (method: string, path: string, cookie: string, body?: string) =>
  app.request(
    `${BASE}${path}`,
    {
      method,
      headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookie },
      ...(body === undefined ? {} : { body }),
    },
    env,
  );
const req = (method: string, path: string, cookie: string, body?: unknown) =>
  raw(method, path, cookie, body === undefined ? undefined : JSON.stringify(body));
const ok = async <T>(r: Response | Promise<Response>): Promise<T> => {
  const res = await r;
  expect(res.status, await res.clone().text()).toBeLessThan(300);
  return (await res.json()) as T;
};
const person = async (login: string) => {
  const u = await createUser(db, { login, passwordHash: HASH, mustChange: false }, 1);
  return `${AUTH.COOKIE}=${await createSession(db, u!.id, 'test', Date.now())}`;
};
const extras = (cookie = mine) => ok<IProjectExtras>(req('GET', '/api/v2/extras', cookie));
const history = async () =>
  (
    await ok<{ items: { text: string }[] }>(
      req('GET', `/api/v2/projects/${project.id}/history`, mine),
    )
  ).items.map((h) => h.text);
const addAccess = async (over: object = {}) =>
  (
    await ok<{ access: IAccess }>(
      req('POST', '/api/v2/accesses', mine, {
        projectId: project.id,
        title: 'Хостинг',
        login: 'admin',
        password: SECRET,
        ...over,
      }),
    )
  ).access;
const addRenewal = async (over: object = {}) =>
  (
    await ok<{ renewal: IRenewal }>(
      req('POST', '/api/v2/renewals', mine, {
        projectId: project.id,
        title: 'Домен',
        due: '2027-01-05',
        ...over,
      }),
    )
  ).renewal;
const startUpload = (size: number, cookie = mine) =>
  req('POST', '/api/v2/files/upload', cookie, {
    projectId: project.id,
    title: 'Договор.pdf',
    mime: 'application/pdf',
    size,
  });
const count = async (table: string) =>
  (await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  env = {
    DB: db,
    CRM_PASSWORD: 'x',
    VAULT_KEY: newKey(),
    ASSETS: { fetch: async () => new Response('page') },
  };
  await app.request(`${BASE}/api/version`, {}, env);
  mine = await person('zaur');
  other = await person('ivan');
  ({ project } = await ok<{ project: IProject }>(
    req('POST', '/api/v2/projects', mine, { name: 'Зерно', template: 'bot' }),
  ));
});

describe('доступы', () => {
  it('пароль лежит в базе зашифрованным, в списках его нет, просмотр виден в истории', async () => {
    const a = await addAccess();
    const row = await db.prepare('SELECT * FROM project_accesses').first<{ secret: string }>();
    expect(row!.secret).toMatch(/^v1\./);
    expect(JSON.stringify(row)).not.toContain(SECRET);
    const all = await extras();
    expect(all).toMatchObject({ vault: true, accesses: [{ ...a, hasPassword: true }] });
    expect(JSON.stringify(all)).not.toContain(row!.secret);

    expect(await history()).not.toContain('Пароль просмотрен: Хостинг');
    const shown = await ok(req('POST', `/api/v2/accesses/${a.id}/reveal`, mine));
    expect(shown).toEqual({ password: SECRET });
    expect(await history()).toContain('Пароль просмотрен: Хостинг');
    expect((await history()).join()).not.toContain(SECRET);
  });

  it('правка без пароля его не трогает, пустой пароль убирает', async () => {
    const a = await addAccess();
    const path = `/api/v2/accesses/${a.id}`;
    await ok(req('PATCH', path, mine, { login: 'root' }));
    expect(await ok(req('POST', `${path}/reveal`, mine))).toEqual({ password: SECRET });
    const { access } = await ok<{ access: IAccess }>(req('PATCH', path, mine, { password: '' }));
    expect(access).toMatchObject({ login: 'root', hasPassword: false });
    expect((await req('POST', `${path}/reveal`, mine)).status).toBe(404);
  });

  it('шифртекст, переложенный в другую запись, и чужой ключ не открываются', async () => {
    const a = await addAccess();
    const b = await addAccess({ title: 'Почта', password: 'другой' });
    await db
      .prepare(
        'UPDATE project_accesses SET secret = (SELECT secret FROM project_accesses WHERE id = ?) WHERE id = ?',
      )
      .bind(a.id, b.id)
      .run();
    expect((await req('POST', `/api/v2/accesses/${b.id}/reveal`, mine)).status).toBe(503);
    env.VAULT_KEY = newKey();
    expect((await req('POST', `/api/v2/accesses/${a.id}/reveal`, mine)).status).toBe(503);
  });

  it('без ключа пароль не сохраняется открыто, а доступ без пароля можно', async () => {
    env.VAULT_KEY = undefined;
    const body = { projectId: project.id, title: 'Хостинг', password: SECRET };
    const res = await req('POST', '/api/v2/accesses', mine, body);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: 'vault_off' });
    expect(await count('project_accesses')).toBe(0);
    await addAccess({ password: '' });
    expect(await extras()).toMatchObject({ vault: false, accesses: [{ hasPassword: false }] });
  });
});

describe('продления', () => {
  it('nextDue: месяц, год, конец месяца, пропущенные сроки', () => {
    expect(nextDue('2027-01-05', 'year', '2026-12-28')).toBe('2028-01-05');
    expect(nextDue('2026-12-30', 'month', '2026-12-28')).toBe('2027-01-30');
    expect(nextDue('2027-01-31', 'month', '2027-01-31')).toBe('2027-02-28');
    expect(nextDue('2028-02-29', 'year', '2028-02-01')).toBe('2029-02-28');
    expect(nextDue('2026-08-31', 'month', '2026-12-28')).toBe('2026-12-31');
  });

  it('«Продлил» двигает срок и пишет в историю; своя подписка живёт без проекта', async () => {
    const r = await addRenewal({ due: '2099-01-05', amount: 1500 });
    expect(r).toMatchObject({ payer: 'client', period: 'year', remindDays: 7 });
    const { renewal } = await ok<{ renewal: IRenewal }>(
      req('POST', `/api/v2/renewals/${r.id}/renew`, mine),
    );
    expect(renewal).toEqual({ ...r, due: '2100-01-05' });
    expect(await history()).toContain('Продлено: Домен, до 05.01.2100');
    const own = await addRenewal({ projectId: null, title: 'Claude', period: 'month' });
    expect((await extras()).renewals).toEqual([own, renewal]);
  });

  it('плохие данные отклоняются', async () => {
    const bad = [{ due: '2027-02-31' }, { due: '' }, { amount: -1 }, { title: ' ' }];
    for (const over of bad) {
      const body = { title: 'Домен', due: '2027-01-05', ...over };
      expect((await req('POST', '/api/v2/renewals', mine, body)).status).toBe(422);
    }
  });
});

describe('файлы', () => {
  it('файл собирается из частей и виден только целым', async () => {
    const size = FILE_PART_BYTES + 5;
    const { file } = await ok<{ file: IProjectFile }>(startUpload(size));
    const parts = ['A'.repeat(base64Length(FILE_PART_BYTES)), 'BBBBBBB='];
    const at = (pos: number) => `/api/v2/files/${file.id}/parts/${pos}`;
    expect((await raw('PUT', at(0), mine, 'AAAA')).status).toBe(422);
    expect(await ok(raw('PUT', at(1), mine, parts[1]))).toEqual({ ready: false });
    expect((await extras()).files).toEqual([]);
    expect((await req('GET', at(1), mine)).status).toBe(404);
    expect(await ok(raw('PUT', at(0), mine, parts[0]))).toEqual({ ready: true });
    expect((await extras()).files).toEqual([file]);
    expect(await history()).toContain('Добавлен файл: Договор.pdf');
    for (const [i, p] of parts.entries()) {
      const res = await req('GET', at(i), mine);
      expect(res.headers.get('content-type')).toContain('text/plain');
      expect((await res.text()) === p).toBe(true);
    }
    // готовый файл подменить нельзя
    expect((await raw('PUT', at(1), mine, parts[1])).status).toBe(409);
    await ok(req('DELETE', `/api/v2/files/${file.id}`, mine));
    expect(await count('project_file_parts')).toBe(0);
  });

  it('большой файл и нехватка места', async () => {
    const big = await startUpload(MAX_FILE_BYTES + 1);
    expect([big.status, await big.json()]).toMatchObject([413, { error: 'file_too_big' }]);
    for (let i = 0; i < OWNER_FILES_BYTES / MAX_FILE_BYTES; i++)
      await ok(startUpload(MAX_FILE_BYTES));
    const full = await startUpload(1);
    expect([full.status, await full.json()]).toMatchObject([413, { error: 'files_full' }]);
    // брошенные загрузки через час освобождают место
    await db.prepare('UPDATE project_files SET created = 1').run();
    await ok(startUpload(1));
    expect(await count('project_files')).toBe(1);
  });

  it('ссылка принимается только https', async () => {
    const link = (url: string) =>
      req('POST', '/api/v2/files', mine, { projectId: project.id, title: 'Логотип', url });
    for (const url of ['', 'javascript:alert(1)', 'http://x.ru', 'data:text/html,x'])
      expect((await link(url)).status, url).toBe(422);
    const { file } = await ok<{ file: IProjectFile }>(link('https://drive.google.com/x'));
    expect((await extras()).files).toEqual([file]);
  });
});

describe('границы', () => {
  it('другой человек ничего не видит и не меняет', async () => {
    const a = await addAccess();
    const r = await addRenewal();
    const { file } = await ok<{ file: IProjectFile }>(startUpload(3));
    const before = await extras();
    const tries: [string, string, unknown?][] = [
      ['POST', '/api/v2/accesses', { projectId: project.id, title: 'x' }],
      ['PATCH', `/api/v2/accesses/${a.id}`, { title: 'x' }],
      ['DELETE', `/api/v2/accesses/${a.id}`],
      ['POST', `/api/v2/accesses/${a.id}/reveal`],
      ['POST', '/api/v2/renewals', { projectId: project.id, title: 'x', due: '2027-01-01' }],
      ['PATCH', `/api/v2/renewals/${r.id}`, { title: 'x' }],
      ['POST', `/api/v2/renewals/${r.id}/renew`],
      ['DELETE', `/api/v2/renewals/${r.id}`],
      ['POST', '/api/v2/files', { projectId: project.id, title: 'x', url: 'https://x.ru' }],
      ['PATCH', `/api/v2/files/${file.id}`, { title: 'x' }],
      ['DELETE', `/api/v2/files/${file.id}`],
    ];
    for (const [m, path, body] of tries)
      expect((await req(m, path, other, body)).status, `${m} ${path}`).toBe(404);
    expect((await startUpload(3, other)).status).toBe(404);
    const part = `/api/v2/files/${file.id}/parts/0`;
    expect((await raw('PUT', part, other, 'AAAA')).status).toBe(404);
    await ok(raw('PUT', part, mine, 'AAAA'));
    expect((await req('GET', part, other)).status).toBe(404);
    expect(await extras(other)).toMatchObject({ accesses: [], renewals: [], files: [] });
    expect(await extras()).toEqual({ ...before, files: [file] });
  });

  it('проект удалён: его доступов, продлений и файлов не остаётся', async () => {
    await addAccess();
    await addRenewal();
    const { file } = await ok<{ file: IProjectFile }>(startUpload(3));
    await ok(raw('PUT', `/api/v2/files/${file.id}/parts/0`, mine, 'AAAA'));
    await ok(req('DELETE', `/api/v2/projects/${project.id}`, mine));
    for (const t of ['accesses', 'renewals', 'files', 'file_parts'])
      expect(await count(`project_${t}`), t).toBe(0);
  });

  it('миграция создаёт то же, что ensureSchema, и полностью откатывается', async () => {
    const moduleName = 'node:fs';
    const { readFileSync } = (await import(/* @vite-ignore */ moduleName)) as {
      readFileSync: (path: string, enc: 'utf8') => string;
    };
    const up = readFileSync('migrations/202612281030_project_extras.sql', 'utf8');
    const down = readFileSync('migrations/down/202612281030_project_extras.down.sql', 'utf8');
    const flat = (q: string) => q.replace(/\s+/g, ' ').replace(/;$/, '').trim();
    const { results } = await db
      .prepare(
        `SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND tbl_name IN
         ('project_accesses','project_renewals','project_files','project_file_parts')`,
      )
      .all<{ type: string; name: string; sql: string }>();
    expect(results.filter((r) => r.type === 'trigger')).toHaveLength(EXTRAS_TRIGGERS.length);
    for (const r of results) {
      const sql = r.sql.replace(/^CREATE (TABLE|INDEX|TRIGGER) /, 'CREATE $1 IF NOT EXISTS ');
      expect(flat(up), r.name).toContain(flat(sql));
      expect(down).toContain(`DROP ${r.type.toUpperCase()} IF EXISTS ${r.name};`);
    }
  });
});
