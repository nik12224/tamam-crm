import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSession, createUser } from '../auth/store';
import { createLinkCode, redeemLinkCode, unlinkTelegram } from '../auth/telegramStore';
import { setRecoveryCode } from '../auth/recoveryStore';
import { AUTH } from '../config/auth';
import { TELEGRAM } from '../config/telegram';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import app from '../index';
import { createTestDb } from '../testing/d1Shim';

const BASE = 'https://crm.test';
const TOKEN = '100200:test-token';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const NOW = Date.UTC(2026, 11, 28, 10, 0);
const ZAUR = 7001;
const IVAN = 7002;

let db: D1Database;
let env: Record<string, unknown>;
let ids: Record<'zaur' | 'ivan', string>;

/** Подпись считаем отдельно, средствами Node, чтобы не проверять свой код им же. */
async function initData(tgId: number, over: Record<string, string> = {}, token = TOKEN) {
  const name = 'node:crypto';
  const { createHmac } = (await import(/* @vite-ignore */ name)) as {
    createHmac: (
      alg: string,
      key: unknown,
    ) => { update: (s: string) => { digest: (enc?: string) => string } };
  };
  const fields: Record<string, string> = {
    query_id: 'AAE',
    user: JSON.stringify({ id: tgId, first_name: 'Тест & Ко' }),
    auth_date: String(NOW / 1000),
    signature: 'abc',
    ...over,
  };
  const text = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');
  const key = createHmac('sha256', 'WebAppData').update(token).digest();
  return new URLSearchParams({
    ...fields,
    hash: createHmac('sha256', key).update(text).digest('hex'),
  }).toString();
}

const login = (body: object, cookie = '', origin = BASE) =>
  app.request(
    `${BASE}/api/tg/login`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie },
      body: JSON.stringify(body),
    },
    env,
  );
const cookieOf = (res: Response) => (res.headers.get('Set-Cookie') ?? '').split(';')[0]!;
const whoAmI = async (cookie: string) => {
  const res = await app.request(`${BASE}/api/me`, { headers: { Cookie: cookie } }, env);
  return res.ok ? ((await res.json()) as { user: { login: string } }).user.login : res.status;
};
const connect = async (who: 'zaur' | 'ivan', tgId: number) =>
  redeemLinkCode(
    db,
    await createLinkCode(db, ids[who], NOW),
    { id: tgId, name: who, username: '' },
    NOW,
  );
const sessions = async () =>
  (await db.prepare('SELECT COUNT(*) AS n FROM sessions').first<{ n: number }>())!.n;
const page = (path: string) => app.request(`${BASE}${path}`, {}, env);

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  vi.stubGlobal('fetch', async () => Response.json({ ok: true, result: true }));
  resetSchemaCache();
  db = await createTestDb();
  env = {
    DB: db,
    CRM_PASSWORD: 'x',
    TELEGRAM_BOT_TOKEN: TOKEN,
    ASSETS: { fetch: async (r: Request) => new Response(new URL(r.url).pathname) },
  };
  await ensureSchema(db);
  const add = async (name: string) =>
    (await createUser(db, { login: name, passwordHash: HASH, mustChange: false }, NOW))!.id;
  ids = { zaur: await add('zaur'), ivan: await add('ivan') };
  await connect('zaur', ZAUR);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('вход из Telegram', () => {
  it('настоящая подпись пускает того, чей Telegram подключён', async () => {
    const res = await login({ initData: await initData(ZAUR) });
    expect(res.status).toBe(200);
    expect(res.headers.get('Set-Cookie')).toMatch(/^__Host-session=.*HttpOnly; Secure/);
    expect(await whoAmI(cookieOf(res))).toBe('zaur');
  });

  it('чужая подпись, подменённый человек, мусор: отказ', async () => {
    const good = await initData(ZAUR);
    const forged = new URLSearchParams(good);
    forged.set('user', JSON.stringify({ id: IVAN }));
    for (const bad of [
      await initData(ZAUR, {}, '100200:other'),
      forged.toString(),
      good.replace(/hash=\w+/, 'hash='),
      good.replace(/&?hash=\w+/, ''),
      'мусор',
      await initData(ZAUR, { user: 'null' }),
      await initData(ZAUR, { user: '{"id":"7001"}' }),
      await initData(ZAUR, { auth_date: 'x' }),
    ]) {
      const res = await login({ initData: bad });
      expect(res.status).toBe(401);
      expect(res.headers.get('Set-Cookie')).toBeNull();
    }
  });

  it('старая подпись не пускает, но уже вошедшему не мешает', async () => {
    const data = await initData(ZAUR);
    const cookie = cookieOf(await login({ initData: data }));
    vi.setSystemTime(NOW + TELEGRAM.INIT_DATA_MS + 1000);
    const late = await login({ initData: data });
    expect(await late.json()).toMatchObject({ error: 'tg_expired' });
    expect((await login({ initData: data }, cookie)).status).toBe(200);
  });

  it('неподключённый и закрытый вход: отказ, без ключа бота выключено', async () => {
    expect((await login({ initData: await initData(IVAN) })).status).toBe(403);
    await db.prepare('UPDATE users SET disabled = 1 WHERE id = ?').bind(ids.zaur).run();
    expect((await login({ initData: await initData(ZAUR) })).status).toBe(403);
    env.TELEGRAM_BOT_TOKEN = undefined;
    expect((await login({ initData: await initData(ZAUR) })).status).toBe(503);
  });

  it('с чужого сайта не принимает', async () => {
    const res = await login({ initData: await initData(ZAUR) }, '', 'https://evil.test');
    expect(res.status).toBe(403);
  });

  it('повторные открытия не плодят сессии', async () => {
    const cookie = cookieOf(await login({ initData: await initData(ZAUR) }));
    await login({ initData: await initData(ZAUR) }, cookie);
    expect(await sessions()).toBe(1);
  });

  it('вошедшего другого человека меняет только с согласия', async () => {
    const ivan = `${AUTH.COOKIE}=${await createSession(db, ids.ivan, 'test', NOW)}`;
    const data = await initData(ZAUR);
    const ask = await login({ initData: data }, ivan);
    expect(ask.status).toBe(409);
    expect(await ask.json()).toMatchObject({ details: { current: 'ivan', next: 'zaur' } });
    const yes = await login({ initData: data, switchUser: true }, ivan);
    expect(await whoAmI(cookieOf(yes))).toBe('zaur');
  });
});

describe('отключение закрывает CRM внутри Telegram', () => {
  it('кнопкой: сессия Telegram гаснет, обычная остаётся', async () => {
    const tg = cookieOf(await login({ initData: await initData(ZAUR) }));
    const web = `${AUTH.COOKIE}=${await createSession(db, ids.zaur, 'Mozilla', NOW)}`;
    await unlinkTelegram(db, ids.zaur);
    expect(await whoAmI(tg)).toBe(401);
    expect(await whoAmI(web)).toBe('zaur');
  });

  it('другой Telegram вместо прежнего: прежний выходит', async () => {
    const tg = cookieOf(await login({ initData: await initData(ZAUR) }));
    await connect('zaur', IVAN);
    expect(await whoAmI(tg)).toBe(401);
    expect((await login({ initData: await initData(ZAUR) })).status).toBe(403);
  });

  it('«Выйти на всех устройствах» и восстановление пароля отключают Telegram', async () => {
    const send = (path: string, cookie: string, body: object) =>
      app.request(
        `${BASE}${path}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookie },
          body: JSON.stringify(body),
        },
        env,
      );
    const tg = cookieOf(await login({ initData: await initData(ZAUR) }));
    expect((await send('/api/me/logout-all', tg, {})).status).toBe(200);
    expect((await login({ initData: await initData(ZAUR) })).status).toBe(403);

    await connect('zaur', ZAUR);
    const code = await setRecoveryCode(db, ids.zaur, NOW);
    const done = await send('/api/recover', '', {
      login: 'zaur',
      code,
      password: 'Novyi-parol-77',
    });
    expect(done.status).toBe(200);
    expect((await login({ initData: await initData(ZAUR) })).status).toBe(403);
  });
});

describe('страница входа', () => {
  it('открыта без входа, во вложенном окне только у Telegram', async () => {
    const res = await page('/tg/app');
    expect(await res.text()).toBe('/tg-app.html');
    expect(res.headers.get('X-Frame-Options')).toBeNull();
    expect(res.headers.get('Content-Security-Policy')).toContain(
      "frame-ancestors 'self' https://web.telegram.org",
    );
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('сама CRM без входа закрыта и во вложенное окно не пускает', async () => {
    const closed = await page('/app/leads');
    expect(closed.status).toBe(302);
    const loginPage = await page('/login.html');
    expect(loginPage.headers.get('X-Frame-Options')).toBe('DENY');
  });
});
