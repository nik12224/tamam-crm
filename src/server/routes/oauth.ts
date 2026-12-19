/**
 * Вход нейросети по кнопке «Разрешить» (OAuth 2.1 + PKCE, так подключаются MCP-клиенты вроде Claude).
 * Человек вставляет в Claude только адрес <CRM>/mcp. Claude сам находит, как войти (/.well-known),
 * регистрируется (/oauth/register), открывает страницу «Разрешить» (/oauth/authorize) и меняет код
 * на обычный ключ нейросети (/oauth/token). Ключ человек не видит и не копирует.
 */
import { Hono, type Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { listAiTokens } from '../auth/aiStore';
import {
  createCode,
  findClient,
  issueTokens,
  registerClient,
  rotateTokens,
  takeCode,
  type IOauthClient,
} from '../auth/oauthStore';
import { readCookie } from '../auth/session';
import { findSession, type IUser } from '../auth/store';
import { AI } from '../config/ai';
import { AUTH } from '../config/auth';
import { HTTP_STATUS } from '../config/http';
import { OAUTH, OAUTH_LEVELS, type TOauthLevel } from '../config/oauth';
import { MS_PER_MINUTE, MS_PER_SECOND } from '../config/time';
import type { IEnv } from '../env';
import { consentPage, errorPage } from './oauthPage';

type TCtx = Context<{ Bindings: IEnv }>;

const originOf = (c: TCtx): string => new URL(c.req.url).origin;

/** Адрес, на который программа просит вернуть человека: https или свой компьютер (Claude Code, приложения). */
export function isAllowedRedirect(raw: string): boolean {
  if (raw.length > OAUTH.URI_MAX) return false;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.hash || u.username || u.password) return false;
  if (u.protocol === 'https:') return true;
  return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
}

const b64url = (bytes: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** PKCE S256: программа доказывает, что код пришёл именно ей. */
export async function pkceMatches(verifier: string, challenge: string): Promise<boolean> {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(digest) === challenge;
}

const PAGE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'",
  // same-origin, а не no-referrer: иначе браузер шлёт Origin: null и «Разрешить» не пройдёт проверку
  'Referrer-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow',
};

const html = (c: TCtx, body: string, status: number = HTTP_STATUS.OK) =>
  c.html(body, status as ContentfulStatusCode, PAGE_HEADERS);

const oauthError = (
  c: TCtx,
  error: string,
  description: string,
  status: number = HTTP_STATUS.BAD_REQUEST,
) =>
  c.json({ error, error_description: description }, status as ContentfulStatusCode, {
    'Cache-Control': 'no-store',
  });

async function sessionUser(c: TCtx): Promise<IUser | null> {
  const s = await findSession(
    c.env.DB,
    readCookie(c.req.header('Cookie'), AUTH.COOKIE),
    Date.now(),
  );
  return s ? s.user : null;
}

/** Ссылка обратно в программу с кодом или ошибкой. state возвращается как пришёл. */
function backTo(redirectUri: string, params: Record<string, string>): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
}

interface IAuthRequest {
  client: IOauthClient;
  redirectUri: string;
  challenge: string;
  state: string;
}

/** Проверка запроса на «Разрешить». Ошибку в клиенте или адресе возврата показываем на странице, а не отправляем туда. */
async function readAuthRequest(
  c: TCtx,
  p: Record<string, string | undefined>,
): Promise<IAuthRequest | { page: string }> {
  const fail = (text: string) => ({ page: errorPage('Не получилось подключить', text) });
  const client = p.client_id ? await findClient(c.env.DB, p.client_id) : null;
  if (!client) return fail('Программа не зарегистрирована. Начните подключение в ней заново.');
  const redirectUri =
    p.redirect_uri || (client.redirectUris.length === 1 ? client.redirectUris[0]! : '');
  if (!redirectUri || !client.redirectUris.includes(redirectUri))
    return fail('Адрес возврата не совпадает с тем, что программа указала при регистрации.');
  const challenge = p.code_challenge ?? '';
  if (
    p.response_type !== 'code' ||
    p.code_challenge_method !== 'S256' ||
    challenge.length < OAUTH.CHALLENGE_MIN ||
    challenge.length > OAUTH.CHALLENGE_MAX
  )
    return fail(
      'Программа прислала неполный запрос (нужен PKCE S256). Обновите её и попробуйте снова.',
    );
  return { client, redirectUri, challenge, state: (p.state ?? '').slice(0, OAUTH.STATE_MAX) };
}

const tooMany = () =>
  errorPage(
    'Слишком много подключений',
    `У вас уже ${AI.MAX_TOKENS} подключённых нейросетей. Отключите лишнюю в CRM, раздел «Нейросети», и попробуйте снова.`,
  );

/** Мягкий предел регистраций с одного адреса. На каждом сервере свой счётчик. */
const registerHits = new Map<string, { from: number; n: number }>();
function registerLimited(ip: string, now: number): boolean {
  const cur = registerHits.get(ip);
  if (!cur || now - cur.from >= MS_PER_MINUTE) {
    registerHits.set(ip, { from: now, n: 1 });
    return false;
  }
  cur.n += 1;
  return cur.n > OAUTH.REGISTER_PER_MINUTE;
}

async function readParams(c: TCtx): Promise<Record<string, string>> {
  const type = c.req.header('Content-Type') ?? '';
  if (type.includes('application/json')) {
    const v: unknown = await c.req.json().catch(() => ({}));
    const out: Record<string, string> = {};
    if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) if (typeof x === 'string') out[k] = x;
    return out;
  }
  const form = await c.req.parseBody().catch(() => ({}));
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(form)) if (typeof x === 'string') out[k] = x;
  return out;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, MCP-Protocol-Version',
};

/** /.well-known: как войти. Открыто без входа, в ответе только адреса. */
export const oauthWellKnown = new Hono<{ Bindings: IEnv }>()
  .use('*', async (c, next) => {
    await next();
    for (const [k, v] of Object.entries(CORS)) c.res.headers.set(k, v);
  })
  .options('*', (c) => c.body(null, HTTP_STATUS.NO_CONTENT))
  .get('/oauth-protected-resource/*', (c) => c.json(resourceMeta(c)))
  .get('/oauth-protected-resource', (c) => c.json(resourceMeta(c)))
  .get('/oauth-authorization-server/*', (c) => c.json(serverMeta(c)))
  .get('/oauth-authorization-server', (c) => c.json(serverMeta(c)))
  .get('/openid-configuration', (c) => c.json(serverMeta(c)));

function resourceMeta(c: TCtx) {
  const o = originOf(c);
  return {
    resource: `${o}/mcp`,
    authorization_servers: [o],
    bearer_methods_supported: ['header'],
    scopes_supported: [OAUTH.SCOPE],
    resource_name: 'Tamam CRM',
  };
}

function serverMeta(c: TCtx) {
  const o = originOf(c);
  return {
    issuer: o,
    authorization_endpoint: `${o}/oauth/authorize`,
    token_endpoint: `${o}/oauth/token`,
    registration_endpoint: `${o}/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [OAUTH.SCOPE],
  };
}

export const oauthApi = new Hono<{ Bindings: IEnv }>()
  .use('*', async (c, next) => {
    await next();
    if (c.req.path !== '/oauth/authorize')
      for (const [k, v] of Object.entries(CORS)) c.res.headers.set(k, v);
  })
  .options('*', (c) => c.body(null, HTTP_STATUS.NO_CONTENT))

  // Программа регистрируется сама (RFC 7591), секрет ей не выдаётся.
  .post('/register', async (c) => {
    const now = Date.now();
    if (registerLimited(c.req.header('CF-Connecting-IP') ?? 'local', now))
      return oauthError(
        c,
        'slow_down',
        'Слишком много регистраций, подождите минуту.',
        HTTP_STATUS.TOO_MANY_REQUESTS,
      );
    const body: unknown = await c.req.json().catch(() => null);
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const uris = Array.isArray(b.redirect_uris)
      ? b.redirect_uris.filter((x): x is string => typeof x === 'string')
      : [];
    if (!uris.length || uris.length > OAUTH.URIS_MAX || !uris.every(isAllowedRedirect))
      return oauthError(c, 'invalid_redirect_uri', 'Нужен адрес возврата https или localhost.');
    const name =
      typeof b.client_name === 'string' ? b.client_name.trim().slice(0, OAUTH.NAME_MAX) : '';
    const client = await registerClient(c.env.DB, { name, redirectUris: uris }, now);
    return c.json(
      {
        client_id: client.id,
        client_id_issued_at: Math.floor(now / MS_PER_SECOND),
        client_name: client.name,
        redirect_uris: client.redirectUris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      },
      HTTP_STATUS.CREATED,
    );
  })

  // Страница «Разрешить доступ». Без входа сначала на страницу входа, потом обратно сюда.
  .get('/authorize', async (c) => {
    const req = await readAuthRequest(c, c.req.query());
    if ('page' in req) return html(c, req.page, HTTP_STATUS.BAD_REQUEST);
    const user = await sessionUser(c);
    if (!user) {
      const here = new URL(c.req.url);
      return c.redirect(
        `/login.html?next=${encodeURIComponent(here.pathname + here.search)}`,
        HTTP_STATUS.FOUND,
      );
    }
    if (user.mustChange)
      return html(
        c,
        errorPage(
          'Сначала задайте свой пароль',
          'Откройте CRM, задайте пароль и начните подключение в нейросети заново.',
        ),
      );
    if ((await listAiTokens(c.env.DB, user.id)).length >= AI.MAX_TOKENS) return html(c, tooMany());
    return html(
      c,
      consentPage({
        clientName: req.client.name,
        redirectHost: new URL(req.redirectUri).host,
        login: user.login,
        level: 'helper',
        hidden: {
          client_id: req.client.id,
          redirect_uri: req.redirectUri,
          code_challenge: req.challenge,
          code_challenge_method: 'S256',
          response_type: 'code',
          state: req.state,
        },
      }),
    );
  })

  // «Разрешить» или «Отмена». Только со своей страницы (Origin) и только вошедшему человеку.
  .post('/authorize', async (c) => {
    const origin = c.req.header('Origin');
    if (origin && origin !== originOf(c))
      return html(
        c,
        errorPage('Запрос не с этой страницы', 'Начните подключение заново.'),
        HTTP_STATUS.FORBIDDEN,
      );
    const p = await readParams(c);
    const req = await readAuthRequest(c, p);
    if ('page' in req) return html(c, req.page, HTTP_STATUS.BAD_REQUEST);
    const user = await sessionUser(c);
    if (!user || user.mustChange)
      return html(
        c,
        errorPage('Вы не вошли в CRM', 'Войдите в CRM и начните подключение заново.'),
        HTTP_STATUS.UNAUTHORIZED,
      );
    if (p.decision !== 'allow')
      return c.redirect(
        backTo(req.redirectUri, { error: 'access_denied', state: req.state }),
        HTTP_STATUS.FOUND,
      );
    if ((await listAiTokens(c.env.DB, user.id)).length >= AI.MAX_TOKENS) return html(c, tooMany());
    const level: TOauthLevel = OAUTH_LEVELS.some((l) => l.id === p.level)
      ? (p.level as TOauthLevel)
      : 'viewer';
    const code = await createCode(
      c.env.DB,
      {
        clientId: req.client.id,
        ownerId: user.id,
        redirectUri: req.redirectUri,
        challenge: req.challenge,
        level,
      },
      Date.now(),
    );
    return c.redirect(backTo(req.redirectUri, { code, state: req.state }), HTTP_STATUS.FOUND);
  })

  // Обмен кода на ключ и продление ключа.
  .post('/token', async (c) => {
    const p = await readParams(c);
    const now = Date.now();
    const clientId = p.client_id ?? '';
    if (p.grant_type === 'authorization_code') {
      const code = await takeCode(c.env.DB, p.code ?? '', now);
      if (
        !code ||
        code.clientId !== clientId ||
        (p.redirect_uri && p.redirect_uri !== code.redirectUri)
      )
        return oauthError(c, 'invalid_grant', 'Код неверный, уже использован или устарел.');
      if (!(await pkceMatches(p.code_verifier ?? '', code.challenge)))
        return oauthError(c, 'invalid_grant', 'Проверка PKCE не прошла.');
      const client = await findClient(c.env.DB, clientId);
      if (!client)
        return oauthError(
          c,
          'invalid_client',
          'Программа не зарегистрирована.',
          HTTP_STATUS.UNAUTHORIZED,
        );
      if ((await listAiTokens(c.env.DB, code.ownerId)).length >= AI.MAX_TOKENS)
        return oauthError(c, 'access_denied', 'Слишком много подключённых нейросетей.');
      const t = await issueTokens(
        c.env.DB,
        { client, ownerId: code.ownerId, level: code.level },
        now,
      );
      return c.json(
        {
          access_token: t.accessToken,
          token_type: 'Bearer',
          refresh_token: t.refreshToken,
          scope: OAUTH.SCOPE,
        },
        HTTP_STATUS.OK,
        { 'Cache-Control': 'no-store', Pragma: 'no-cache' },
      );
    }
    if (p.grant_type === 'refresh_token') {
      const t = await rotateTokens(c.env.DB, { refreshToken: p.refresh_token ?? '', clientId });
      if (!t) return oauthError(c, 'invalid_grant', 'Доступ отключён или ключ продления устарел.');
      return c.json(
        {
          access_token: t.accessToken,
          token_type: 'Bearer',
          refresh_token: t.refreshToken,
          scope: OAUTH.SCOPE,
        },
        HTTP_STATUS.OK,
        { 'Cache-Control': 'no-store', Pragma: 'no-cache' },
      );
    }
    return oauthError(
      c,
      'unsupported_grant_type',
      'Поддерживаются authorization_code и refresh_token.',
    );
  })
  .all('*', (c) => c.json({ error: 'not_found' }, HTTP_STATUS.NOT_FOUND));
