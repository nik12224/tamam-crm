import { beforeEach, describe, expect, it } from 'vitest';
import { createInvite, listPeople } from '../auth/inviteStore';
import { createSession, createUser } from '../auth/store';
import { AUTH } from '../config/auth';
import { MS_PER_DAY } from '../config/time';
import { resetSchemaCache } from '../db/schema';
import app from '../index';
import { createTestDb } from '../testing/d1Shim';

const BASE = 'https://crm.test';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const PASSWORD = 'Test-pass-2026';

let db: D1Database;
let env: Record<string, unknown>;
let ownerId: string;
let ownerCookie: string;

const req = (path: string, init: RequestInit = {}) => app.request(`${BASE}${path}`, init, env);
const json = (method: string, body: unknown, cookie = '') => ({
  method,
  headers: {
    'Content-Type': 'application/json',
    Origin: BASE,
    ...(cookie ? { Cookie: cookie } : {}),
  },
  body: JSON.stringify(body),
});
const person = (over: Record<string, unknown> = {}) => ({
  name: 'Али Мамедов',
  login: 'ali',
  email: 'Ali@Example.com',
  password: PASSWORD,
  ...over,
});
const register = (code: string, over: Record<string, unknown> = {}) =>
  req('/api/register', json('POST', { code, ...person(over) }));
const sessionOf = (r: Response) => (r.headers.get('Set-Cookie') ?? '').split(';')[0] ?? '';

async function newInvite(maxUses = 5, days = 7) {
  const r = await req(
    '/api/v2/invites',
    json('POST', { note: 'курс', maxUses, days }, ownerCookie),
  );
  expect(r.status).toBe(201);
  return ((await r.json()) as { item: { id: string; code: string } }).item;
}

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  env = { DB: db, CRM_PASSWORD: 'x', ASSETS: { fetch: async () => new Response('page') } };
  await req('/api/version');
  const owner = await createUser(db, { login: 'owner', passwordHash: HASH, mustChange: false }, 1);
  ownerId = owner!.id;
  ownerCookie = `${AUTH.COOKIE}=${await createSession(db, ownerId, 'test', Date.now())}`;
});

describe('регистрация по ссылке-приглашению', () => {
  it('человек регистрируется, сразу входит и видит пустую CRM', async () => {
    const { code } = await newInvite();
    expect((await req(`/api/invite/${code}`)).status).toBe(200);

    const r = await register(code, {
      telegram: 'https://t.me/ali_m',
      whatsapp: '+7 900 123-45-67',
    });
    expect(r.status).toBe(201);
    const cookie = sessionOf(r);
    expect(cookie.startsWith(`${AUTH.COOKIE}=`)).toBe(true);

    const me = (await (await req('/api/me', { headers: { Cookie: cookie } })).json()) as {
      user: { login: string; mustChange: boolean; owner: boolean; recovery: number };
    };
    expect(me.user).toMatchObject({ login: 'ali', mustChange: false, owner: false });
    // код восстановления пароля выдаётся сразу при регистрации
    expect(me.user.recovery).toBeGreaterThan(0);
    const leads = await req('/api/v2/leads', { headers: { Cookie: cookie } });
    expect(await leads.json()).toMatchObject({ items: [] });

    const [p] = await listPeople(db, ownerId);
    expect(p).toMatchObject({
      login: 'ali',
      name: 'Али Мамедов',
      email: 'ali@example.com',
      telegram: 'ali_m',
      whatsapp: '+79001234567',
      invite: 'курс',
      byInvite: true,
    });
  });

  it('без работающей ссылки зарегистрироваться нельзя', async () => {
    expect((await req('/api/invite/nope')).status).toBe(404);
    const bad = await register('nope');
    expect(bad.status).toBe(404);
    expect(await bad.json()).toMatchObject({ error: 'invite_invalid' });

    // выключенная
    const off = await newInvite();
    await req(`/api/v2/invites/${off.id}`, json('DELETE', {}, ownerCookie));
    expect((await register(off.code)).status).toBe(404);

    // просроченная
    const old = await createInvite(
      db,
      ownerId,
      { note: '', maxUses: 5, days: 1 },
      Date.now() - 2 * MS_PER_DAY,
    );
    expect((await register(old.code)).status).toBe(404);
    expect(await listPeople(db, ownerId)).toHaveLength(0);
  });

  it('мест по ссылке ровно столько, сколько задано', async () => {
    const { code } = await newInvite(1);
    expect((await register(code)).status).toBe(201);
    const second = await register(code, { login: 'veli', email: 'veli@example.com' });
    expect(second.status).toBe(404);
    expect(await listPeople(db, ownerId)).toHaveLength(1);
  });

  it('занятый логин и почта не тратят место, слабый пароль и плохие поля отклоняются', async () => {
    const { code } = await newInvite(2);
    expect((await register(code)).status).toBe(201);

    const sameLogin = await register(code, { email: 'other@example.com' });
    expect(sameLogin.status).toBe(409);
    expect(await sameLogin.json()).toMatchObject({ error: 'login_taken' });
    const ownerLogin = await register(code, { login: 'OWNER', email: 'o@example.com' });
    expect(await ownerLogin.json()).toMatchObject({ error: 'login_taken' });
    const sameEmail = await register(code, { login: 'veli', email: 'ALI@example.com' });
    expect(await sameEmail.json()).toMatchObject({ error: 'email_taken' });

    const weak = await register(code, {
      login: 'veli',
      email: 'veli@example.com',
      password: 'aaaaaaaa',
    });
    expect(await weak.json()).toMatchObject({ error: 'weak_password' });
    for (const over of [
      { name: 'Али 2' },
      { login: 'ве ли' },
      { email: 'не почта' },
      { whatsapp: '123' },
    ]) {
      const r = await register(code, { login: 'veli', email: 'veli@example.com', ...over });
      expect(r.status).toBe(422);
    }

    // после всех отказов второе место всё ещё свободно
    expect((await register(code, { login: 'veli', email: 'veli@example.com' })).status).toBe(201);
  });

  it('регистрация с чужого сайта не проходит', async () => {
    const { code } = await newInvite();
    const r = await req('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ code, ...person() }),
    });
    expect(r.status).toBe(403);
  });

  it('ссылки и людей видит только владелец, новый человек не может приглашать', async () => {
    const { code } = await newInvite();
    const cookie = sessionOf(await register(code));
    for (const path of ['/api/v2/invites', '/api/v2/invites/people']) {
      const r = await req(path, { headers: { Cookie: cookie } });
      expect(r.status).toBe(403);
    }
    const create = await req('/api/v2/invites', json('POST', { maxUses: 5, days: 5 }, cookie));
    expect(create.status).toBe(403);
    expect((await req('/api/v2/invites', { headers: { Cookie: ownerCookie } })).status).toBe(200);
  });

  it('владелец закрывает человеку вход: сессия обрывается, войти нельзя, потом открывает обратно', async () => {
    const { code } = await newInvite();
    const cookie = sessionOf(await register(code));
    const [p] = await listPeople(db, ownerId);

    const off = await req(
      `/api/v2/invites/people/${p!.id}`,
      json('PATCH', { disabled: true }, ownerCookie),
    );
    expect(off.status).toBe(200);
    expect((await req('/api/me', { headers: { Cookie: cookie } })).status).toBe(401);
    const login = () => req('/api/login', json('POST', { login: 'ali', password: PASSWORD }));
    expect((await login()).status).toBe(401);

    await req(`/api/v2/invites/people/${p!.id}`, json('PATCH', { disabled: false }, ownerCookie));
    expect((await login()).status).toBe(200);

    // себе вход закрыть нельзя
    const self = await req(
      `/api/v2/invites/people/${ownerId}`,
      json('PATCH', { disabled: true }, ownerCookie),
    );
    expect(self.status).toBe(404);
  });

  it('страница /join/<код> открывается без входа, остальные страницы ведут на вход', async () => {
    const join = await req('/join/abc');
    expect(join.status).toBe(200);
    expect(join.headers.get('Referrer-Policy')).toBe('same-origin');
    expect(join.headers.get('Cache-Control')).toBe('no-store');
    expect((await req('/join.html')).status).toBe(302);
    expect((await req('/app/')).status).toBe(302);
  });
});
