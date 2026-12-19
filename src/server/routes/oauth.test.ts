import { beforeEach, describe, expect, it } from 'vitest';
import { listAiTokens, revokeAiToken } from '../auth/aiStore';
import { createSession, createUser } from '../auth/store';
import { AUTH } from '../config/auth';
import { resetSchemaCache } from '../db/schema';
import app from '../index';
import { createTestDb } from '../testing/d1Shim';
import { isAllowedRedirect, pkceMatches } from './oauth';

const BASE = 'https://crm.test';
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const VERIFIER = 'a'.repeat(50);

let db: D1Database;
let env: Record<string, unknown>;
let cookie: string;
let ownerId: string;

const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const challengeOf = async (v: string) =>
  b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));

const req = (path: string, init: RequestInit = {}) => app.request(`${BASE}${path}`, init, env);
const form = (data: Record<string, string>) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE, Cookie: cookie },
  body: new URLSearchParams(data).toString(),
});

async function register(name = 'Claude') {
  const r = await req('/oauth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: name, redirect_uris: [REDIRECT] }),
  });
  expect(r.status).toBe(201);
  return ((await r.json()) as { client_id: string }).client_id;
}

async function authParams(clientId: string) {
  return {
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT,
    code_challenge: await challengeOf(VERIFIER),
    code_challenge_method: 'S256',
    state: 'xyz',
  };
}

async function allow(clientId: string, level = 'helper') {
  const r = await req(
    '/oauth/authorize',
    form({ ...(await authParams(clientId)), decision: 'allow', level }),
  );
  expect(r.status).toBe(302);
  const to = new URL(r.headers.get('Location')!);
  expect(to.origin + to.pathname).toBe(REDIRECT);
  expect(to.searchParams.get('state')).toBe('xyz');
  return to.searchParams.get('code')!;
}

const exchange = (clientId: string, code: string, verifier = VERIFIER) =>
  req(
    '/oauth/token',
    form({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      code_verifier: verifier,
      redirect_uri: REDIRECT,
    }),
  );

const mcp = (token: string) =>
  req('/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  env = {
    DB: db,
    CRM_PASSWORD: 'x',
    ASSETS: { fetch: async () => Response.json({ version: 'test' }) },
  };
  await req('/api/version'); // создаёт таблицы
  const u = await createUser(
    db,
    { login: 'zaur', passwordHash: HASH, mustChange: false },
    Date.now(),
  );
  ownerId = u!.id;
  cookie = `${AUTH.COOKIE}=${await createSession(db, ownerId, 'test', Date.now())}`;
});

describe('подключение нейросети кнопкой «Разрешить»', () => {
  it('без ключа /mcp подсказывает, где войти, а /.well-known отдаёт адреса', async () => {
    const r = await req('/mcp', { method: 'POST', body: '{}' });
    expect(r.status).toBe(401);
    expect(r.headers.get('WWW-Authenticate')).toContain(
      `resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp"`,
    );
    const res = (await (await req('/.well-known/oauth-protected-resource/mcp')).json()) as {
      resource: string;
      authorization_servers: string[];
    };
    expect(res).toMatchObject({ resource: `${BASE}/mcp`, authorization_servers: [BASE] });
    const meta = (await (await req('/.well-known/oauth-authorization-server')).json()) as Record<
      string,
      unknown
    >;
    expect(meta).toMatchObject({
      token_endpoint: `${BASE}/oauth/token`,
      registration_endpoint: `${BASE}/oauth/register`,
      code_challenge_methods_supported: ['S256'],
    });
  });

  it('весь путь: регистрация, «Разрешить», ключ, работа в MCP, продление', async () => {
    const clientId = await register();
    const page = await req(`/oauth/authorize?${new URLSearchParams(await authParams(clientId))}`, {
      headers: { Cookie: cookie },
    });
    expect(page.status).toBe(200);
    expect(page.headers.get('X-Frame-Options')).toBe('DENY');
    const text = await page.text();
    expect(text).toContain('«Claude» просит доступ');
    expect(text).toContain('claude.ai');

    const code = await allow(clientId, 'viewer');
    const t = await exchange(clientId, code);
    expect(t.status).toBe(200);
    const tok = (await t.json()) as { access_token: string; refresh_token: string };
    expect(tok.access_token.startsWith('tcrm_')).toBe(true);

    const tools = (await (await mcp(tok.access_token)).json()) as {
      result: { tools: { name: string }[] };
    };
    const names = tools.result.tools.map((x) => x.name);
    expect(names).toContain('list_leads');
    expect(names).not.toContain('create_lead'); // уровень «только смотреть»

    const listed = await listAiTokens(db, ownerId);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ name: 'Claude', kind: 'claude', permissions: ['read'] });

    const r = await req(
      '/oauth/token',
      form({ grant_type: 'refresh_token', client_id: clientId, refresh_token: tok.refresh_token }),
    );
    expect(r.status).toBe(200);
    const next = (await r.json()) as { access_token: string; refresh_token: string };
    expect((await mcp(next.access_token)).status).toBe(200);
    expect((await mcp(tok.access_token)).status).toBe(401); // старый ключ больше не работает
    const again = await req(
      '/oauth/token',
      form({ grant_type: 'refresh_token', client_id: clientId, refresh_token: tok.refresh_token }),
    );
    expect(again.status).toBe(400);
    expect(await listAiTokens(db, ownerId)).toHaveLength(1); // продление не плодит подключения
  });

  it('код одноразовый и только с верным PKCE', async () => {
    const clientId = await register();
    const code = await allow(clientId);
    expect((await exchange(clientId, code, 'b'.repeat(50))).status).toBe(400);
    expect((await exchange(clientId, code)).status).toBe(400); // код уже сгорел
    const code2 = await allow(clientId);
    const other = await register('Чужая');
    expect((await exchange(other, code2)).status).toBe(400);
  });

  it('«Отключить» в CRM обрывает и ключ, и продление', async () => {
    const clientId = await register();
    const tok = (await (await exchange(clientId, await allow(clientId))).json()) as {
      access_token: string;
      refresh_token: string;
    };
    const [record] = await listAiTokens(db, ownerId);
    await revokeAiToken(db, ownerId, record!.id);
    expect((await mcp(tok.access_token)).status).toBe(401);
    const r = await req(
      '/oauth/token',
      form({ grant_type: 'refresh_token', client_id: clientId, refresh_token: tok.refresh_token }),
    );
    expect(r.status).toBe(400);
  });

  it('без входа ведёт на вход и обратно, чужой сайт и «Отмена» доступа не дают', async () => {
    const clientId = await register();
    const q = new URLSearchParams(await authParams(clientId)).toString();
    const r = await req(`/oauth/authorize?${q}`);
    expect(r.status).toBe(302);
    expect(r.headers.get('Location')).toBe(
      `/login.html?next=${encodeURIComponent(`/oauth/authorize?${q}`)}`,
    );

    const foreign = await req('/oauth/authorize', {
      ...form({ ...(await authParams(clientId)), decision: 'allow', level: 'full' }),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: 'https://evil.test',
        Cookie: cookie,
      },
    });
    expect(foreign.status).toBe(403);

    const noCookie = await req('/oauth/authorize', {
      ...form({ ...(await authParams(clientId)), decision: 'allow' }),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE },
    });
    expect(noCookie.status).toBe(401);

    const deny = await req(
      '/oauth/authorize',
      form({ ...(await authParams(clientId)), decision: 'deny' }),
    );
    expect(new URL(deny.headers.get('Location')!).searchParams.get('error')).toBe('access_denied');
    expect(await listAiTokens(db, ownerId)).toHaveLength(0);
  });

  it('чужой адрес возврата не принимается ни при регистрации, ни при входе', async () => {
    const bad = await req('/oauth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_name: 'x', redirect_uris: ['http://evil.test/cb'] }),
    });
    expect(bad.status).toBe(400);
    const clientId = await register();
    const p = { ...(await authParams(clientId)), redirect_uri: 'https://evil.test/cb' };
    const r = await req(`/oauth/authorize?${new URLSearchParams(p)}`, {
      headers: { Cookie: cookie },
    });
    expect(r.status).toBe(400);
    expect(r.headers.get('Location')).toBeNull();
  });

  it('имя программы на странице экранируется', async () => {
    const clientId = await register('<script>alert(1)</script>');
    const page = await req(`/oauth/authorize?${new URLSearchParams(await authParams(clientId))}`, {
      headers: { Cookie: cookie },
    });
    const text = await page.text();
    expect(text).not.toContain('<script>alert');
    expect(text).toContain('&lt;script&gt;');
  });
});

describe('проверки адреса и PKCE', () => {
  it('адрес возврата: https или свой компьютер', () => {
    expect(isAllowedRedirect(REDIRECT)).toBe(true);
    expect(isAllowedRedirect('http://localhost:33418/callback')).toBe(true);
    expect(isAllowedRedirect('http://127.0.0.1:5000/cb')).toBe(true);
    expect(isAllowedRedirect('http://evil.test/cb')).toBe(false);
    expect(isAllowedRedirect('javascript:alert(1)')).toBe(false);
    expect(isAllowedRedirect('https://a.test/cb#x')).toBe(false);
  });

  it('PKCE S256 по примеру из RFC 7636', async () => {
    expect(
      await pkceMatches(
        'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
      ),
    ).toBe(true);
    expect(await pkceMatches('short', 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')).toBe(false);
  });
});
