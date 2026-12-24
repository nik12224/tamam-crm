import { beforeEach, describe, expect, it } from 'vitest';
import { normalizeRecoveryCode, newRecoveryCode } from '../auth/recoveryStore';
import { createSession, createUser } from '../auth/store';
import { AUTH } from '../config/auth';
import { RECOVERY } from '../config/recovery';
import { resetSchemaCache } from '../db/schema';
import app from '../index';
import { createTestDb } from '../testing/d1Shim';

const BASE = 'https://crm.test';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const PASSWORD = 'Test-pass-2026';
const NEW_PASSWORD = 'Fresh-pass-2027';
const CODE_RE = /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/;

let db: D1Database;
let env: Record<string, unknown>;
let ownerId: string;
let ownerCookie: string;
let ip = 0;

const req = (path: string, init: RequestInit = {}) => app.request(`${BASE}${path}`, init, env);
/** У каждого запроса свой адрес: лимит попыток по адресу не мешает соседним проверкам. */
const json = (method: string, body: unknown, cookie = '', addr = `10.0.0.${++ip}`) => ({
  method,
  headers: {
    'Content-Type': 'application/json',
    Origin: BASE,
    'CF-Connecting-IP': addr,
    ...(cookie ? { Cookie: cookie } : {}),
  },
  body: JSON.stringify(body),
});
const sessionOf = (r: Response) => (r.headers.get('Set-Cookie') ?? '').split(';')[0] ?? '';
const login = (name: string, password: string) =>
  req('/api/login', json('POST', { login: name, password }));
const meStatus = async (cookie: string) =>
  (await req('/api/me', { headers: { Cookie: cookie } })).status;

/** Человек, зарегистрированный по ссылке: его сессия, код восстановления и id. */
async function newPerson(name = 'ali') {
  const inv = await req(
    '/api/v2/invites',
    json('POST', { note: '', maxUses: 5, days: 7 }, ownerCookie),
  );
  const { code } = ((await inv.json()) as { item: { code: string } }).item;
  const r = await req(
    '/api/register',
    json('POST', {
      code,
      name: 'Али Мамедов',
      login: name,
      email: `${name}@example.com`,
      password: PASSWORD,
    }),
  );
  expect(r.status).toBe(201);
  const body = (await r.json()) as { recoveryCode: string };
  const row = await db
    .prepare('SELECT id FROM users WHERE login = ?')
    .bind(name)
    .first<{ id: string }>();
  return { cookie: sessionOf(r), recoveryCode: body.recoveryCode, id: row!.id };
}

const resetLink = async (personId: string, cookie = ownerCookie) =>
  req(`/api/v2/invites/people/${personId}/reset`, json('POST', {}, cookie));

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  env = { DB: db, CRM_PASSWORD: 'x', ASSETS: { fetch: async () => new Response('page') } };
  await req('/api/version');
  const owner = await createUser(db, { login: 'owner', passwordHash: HASH, mustChange: false }, 1);
  ownerId = owner!.id;
  ownerCookie = `${AUTH.COOKIE}=${await createSession(db, ownerId, 'test', Date.now())}`;
});

describe('код восстановления пароля', () => {
  it('код из 16 знаков без похожих букв, ввод с пробелами и строчными считается тем же кодом', () => {
    const code = newRecoveryCode();
    expect(code).toMatch(CODE_RE);
    expect(normalizeRecoveryCode(code)).toHaveLength(RECOVERY.CODE_LENGTH);
    expect(normalizeRecoveryCode(` ${code.toLowerCase().replace(/-/g, ' ')} `)).toBe(
      normalizeRecoveryCode(code),
    );
    expect(newRecoveryCode()).not.toBe(code);
  });

  it('при регистрации выдаётся код, в базе лежит только его хеш', async () => {
    const p = await newPerson();
    expect(p.recoveryCode).toMatch(CODE_RE);
    const row = await db
      .prepare('SELECT recovery_hash FROM users WHERE id = ?')
      .bind(p.id)
      .first<{ recovery_hash: string }>();
    expect(row!.recovery_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.recovery_hash).not.toContain(normalizeRecoveryCode(p.recoveryCode));
  });

  it('по логину и коду задаётся новый пароль: старый пароль, старые сессии и старый код перестают работать', async () => {
    const p = await newPerson();
    const r = await req(
      '/api/recover',
      json('POST', {
        login: 'ALI',
        code: p.recoveryCode.toLowerCase().replace(/-/g, ' '),
        password: NEW_PASSWORD,
      }),
    );
    expect(r.status).toBe(200);
    const body = (await r.json()) as { recoveryCode: string; user: { login: string } };
    expect(body.user.login).toBe('ali');
    expect(body.recoveryCode).toMatch(CODE_RE);
    expect(body.recoveryCode).not.toBe(p.recoveryCode);

    expect(await meStatus(sessionOf(r))).toBe(200); // сразу вошёл
    expect(await meStatus(p.cookie)).toBe(401); // прежнее устройство вышло
    expect((await login('ali', PASSWORD)).status).toBe(401);
    expect((await login('ali', NEW_PASSWORD)).status).toBe(200);

    // старый код одноразовый, новый работает
    const again = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: p.recoveryCode, password: 'Third-pass-2028' }),
    );
    expect(again.status).toBe(401);
    const fresh = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: body.recoveryCode, password: 'Third-pass-2028' }),
    );
    expect(fresh.status).toBe(200);
  });

  it('неверный код и несуществующий логин дают один и тот же ответ', async () => {
    const p = await newPerson();
    const wrongCode = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: 'AAAA-AAAA-AAAA-AAAA', password: NEW_PASSWORD }),
    );
    const noUser = await req(
      '/api/recover',
      json('POST', { login: 'ghost', code: p.recoveryCode, password: NEW_PASSWORD }),
    );
    expect(wrongCode.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(await wrongCode.json()).toEqual(await noUser.json());
    // у владельца кода нет вовсе: пустой хеш не подходит ни к чему
    const noCode = await req(
      '/api/recover',
      json('POST', { login: 'owner', code: 'AAAA-AAAA-AAAA-AAAA', password: NEW_PASSWORD }),
    );
    expect(noCode.status).toBe(401);
    expect((await login('ali', PASSWORD)).status).toBe(200); // пароль не тронут
  });

  it('после пяти неверных кодов восстановление закрыто на время, даже с верным кодом', async () => {
    const p = await newPerson();
    for (let i = 0; i < AUTH.MAX_FAILS; i++) {
      const r = await req(
        '/api/recover',
        json('POST', { login: 'ali', code: 'AAAA-AAAA-AAAA-AAAA', password: NEW_PASSWORD }),
      );
      expect(r.status).toBe(401);
    }
    const locked = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: p.recoveryCode, password: NEW_PASSWORD }),
    );
    expect(locked.status).toBe(429);
    expect(((await locked.json()) as { retryAfter: number }).retryAfter).toBeGreaterThan(0);
  }, 30_000);

  it('слабый пароль отклоняется и не тратит попытку, код остаётся рабочим', async () => {
    const p = await newPerson();
    for (const password of ['short', 'ali', 'aaaaaaaaaa']) {
      const r = await req(
        '/api/recover',
        json('POST', { login: 'ali', code: p.recoveryCode, password }),
      );
      expect(r.status).toBe(422);
      expect(await r.json()).toMatchObject({ error: 'weak_password' });
    }
    const ok = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: p.recoveryCode, password: NEW_PASSWORD }),
    );
    expect(ok.status).toBe(200);
  });

  it('человеку с закрытым входом код не помогает', async () => {
    const p = await newPerson();
    await req(`/api/v2/invites/people/${p.id}`, json('PATCH', { disabled: true }, ownerCookie));
    const r = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: p.recoveryCode, password: NEW_PASSWORD }),
    );
    expect(r.status).toBe(401);
  });

  it('запрос с чужого сайта не проходит', async () => {
    const p = await newPerson();
    const r = await req('/api/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ login: 'ali', code: p.recoveryCode, password: NEW_PASSWORD }),
    });
    expect(r.status).toBe(403);
  });

  it('новый код в «Профиле» создаётся только с текущим паролем, прежний код гаснет', async () => {
    const p = await newPerson();
    const bad = await req('/api/me/recovery', json('POST', { current: 'nope-nope-1' }, p.cookie));
    expect(bad.status).toBe(403);
    expect(await bad.json()).toMatchObject({ error: 'wrong_current_password' });
    expect((await req('/api/me/recovery', json('POST', { current: PASSWORD }))).status).toBe(401);

    const ok = await req('/api/me/recovery', json('POST', { current: PASSWORD }, p.cookie));
    expect(ok.status).toBe(200);
    const fresh = (await ok.json()) as { code: string; created: number };
    expect(fresh.code).toMatch(CODE_RE);
    expect(fresh.code).not.toBe(p.recoveryCode);
    expect(await meStatus(p.cookie)).toBe(200); // сессия на месте

    const old = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: p.recoveryCode, password: NEW_PASSWORD }),
    );
    expect(old.status).toBe(401);
    const now = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: fresh.code, password: NEW_PASSWORD }),
    );
    expect(now.status).toBe(200);
  });
});

describe('ссылка сброса пароля от владельца', () => {
  it('владелец создаёт ссылку, человек задаёт по ней пароль и сразу входит, второй раз ссылка не работает', async () => {
    const p = await newPerson();
    const made = await resetLink(p.id);
    expect(made.status).toBe(201);
    const { token, expires } = (await made.json()) as { token: string; expires: number };
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(expires).toBeGreaterThan(Date.now());
    // в базе хеш, а не сама ссылка
    const stored = await db.prepare('SELECT id FROM password_resets').first<{ id: string }>();
    expect(stored!.id).not.toBe(token);

    // пока ссылкой не воспользовались, старый пароль и сессия действуют
    expect(await meStatus(p.cookie)).toBe(200);
    const check = await req(`/api/reset/${token}`);
    expect(check.status).toBe(200);
    expect(await check.json()).toEqual({ ok: true, login: 'ali' });

    const weak = await req('/api/reset', json('POST', { token, password: 'short' }));
    expect(weak.status).toBe(422);

    const r = await req('/api/reset', json('POST', { token, password: NEW_PASSWORD }));
    expect(r.status).toBe(200);
    const body = (await r.json()) as { recoveryCode: string };
    expect(body.recoveryCode).toMatch(CODE_RE);
    expect(await meStatus(sessionOf(r))).toBe(200);
    expect(await meStatus(p.cookie)).toBe(401);
    expect((await login('ali', PASSWORD)).status).toBe(401);
    expect((await login('ali', NEW_PASSWORD)).status).toBe(200);

    expect((await req(`/api/reset/${token}`)).status).toBe(404);
    const second = await req('/api/reset', json('POST', { token, password: 'Third-pass-2028' }));
    expect(second.status).toBe(404);
    expect(await second.json()).toMatchObject({ error: 'reset_invalid' });
    // прежний код восстановления тоже заменён
    const oldCode = await req(
      '/api/recover',
      json('POST', { login: 'ali', code: p.recoveryCode, password: 'Third-pass-2028' }),
    );
    expect(oldCode.status).toBe(401);
  });

  it('работает только последняя ссылка, просроченная не работает', async () => {
    const p = await newPerson();
    const first = ((await (await resetLink(p.id)).json()) as { token: string }).token;
    const second = ((await (await resetLink(p.id)).json()) as { token: string }).token;
    expect((await req(`/api/reset/${first}`)).status).toBe(404);
    expect((await req(`/api/reset/${second}`)).status).toBe(200);

    await db
      .prepare('UPDATE password_resets SET expires = ?')
      .bind(Date.now() - 1)
      .run();
    expect((await req(`/api/reset/${second}`)).status).toBe(404);
    const r = await req('/api/reset', json('POST', { token: second, password: NEW_PASSWORD }));
    expect(r.status).toBe(404);
    expect((await login('ali', PASSWORD)).status).toBe(200);
  });

  it('ссылку создаёт только владелец, и не себе, и не человеку с закрытым входом', async () => {
    const p = await newPerson();
    const other = await newPerson('veli');
    expect((await resetLink(other.id, p.cookie)).status).toBe(403);
    expect((await resetLink(ownerId)).status).toBe(404);
    expect((await resetLink('no-such-person')).status).toBe(404);

    // ссылка создана, потом вход закрыли: ссылка перестаёт работать
    const { token } = (await (await resetLink(p.id)).json()) as { token: string };
    await req(`/api/v2/invites/people/${p.id}`, json('PATCH', { disabled: true }, ownerCookie));
    expect((await req(`/api/reset/${token}`)).status).toBe(404);
    expect((await resetLink(p.id)).status).toBe(404);
  });

  it('подбор ссылки упирается в лимит попыток', async () => {
    const addr = '10.9.9.9';
    for (let i = 0; i < AUTH.MAX_FAILS; i++) {
      const r = await req(
        '/api/reset',
        json('POST', { token: `guess-${i}`, password: NEW_PASSWORD }, '', addr),
      );
      expect(r.status).toBe(404);
    }
    const locked = await req(
      '/api/reset',
      json('POST', { token: 'guess', password: NEW_PASSWORD }, '', addr),
    );
    expect(locked.status).toBe(429);
  }, 30_000);

  it('страницы /reset и /reset/<токен> открываются без входа и не отдают адрес наружу', async () => {
    for (const path of ['/reset', '/reset/abc']) {
      const r = await req(path);
      expect(r.status).toBe(200);
      expect(r.headers.get('Referrer-Policy')).toBe('same-origin');
      expect(r.headers.get('Cache-Control')).toBe('no-store');
    }
    expect((await req('/reset.html')).status).toBe(302);
    expect((await req('/resetting')).status).toBe(302);
  });
});
