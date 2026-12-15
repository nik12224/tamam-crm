/**
 * Tamam CRM на Cloudflare: Hono + D1 + статика из public/.
 * Пароль только в секрете CRM_PASSWORD (Cloudflare: Worker, Settings, Variables and Secrets).
 *
 * /api/login, /api/logout   вход и выход
 * /api/v2/leads, /api/v2/sites   новый REST API (для React)
 * /api/leads, /api/sites   старый API для public/old.html
 */
import { Hono } from 'hono';
import { readCookie, sameString, SESSION_COOKIE, sessionToken } from './auth/session';
import { ensureSchema } from './db/schema';
import type { TAppEnv } from './env';
import { HttpError } from './lib/http';
import { DEFAULT_TZ } from './lib/time';
import { createD1Repositories } from './repositories/d1';
import { authApi } from './routes/auth';
import { legacyApi } from './routes/legacy';
import { leadsV2 } from './routes/v2/leads';
import { sitesV2 } from './routes/v2/sites';
import { HTTP_STATUS } from './config/http';
import { LIMITS } from './config/limits';

const PUBLIC = new Set([
  '/login.html',
  '/logo.png',
  '/splash.gif',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-32.png',
  '/apple-touch-icon.png',
  '/icon-512.png',
]);
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const app = new Hono<TAppEnv>();

app.onError((err, c) => {
  c.header('Cache-Control', 'no-store');
  if (err instanceof HttpError)
    return c.json({ error: err.code, details: err.details }, err.status);
  console.error(err);
  return c.json(
    { error: 'db_error', detail: String(err?.message ?? err).slice(0, LIMITS.ERROR_DETAIL) },
    HTTP_STATUS.SERVER_ERROR,
  );
});

app.use('*', async (c, next) => {
  if (!c.env.CRM_PASSWORD) {
    return c.text(
      'CRM не настроена: добавьте секрет CRM_PASSWORD в Cloudflare (Worker, Settings, Variables and Secrets).',
      HTTP_STATUS.SERVER_ERROR,
    );
  }
  await next();
});

app.use('/api/*', async (c, next) => {
  await next();
  c.res.headers.set('Cache-Control', 'no-store');
});

app.route('/api', authApi);

// Всё остальное под /api только после входа.
app.use('/api/*', async (c, next) => {
  const token = await sessionToken(c.env.CRM_PASSWORD);
  if (!sameString(readCookie(c.req.header('Cookie'), SESSION_COOKIE), token))
    return c.json({ error: 'unauthorized' }, HTTP_STATUS.UNAUTHORIZED);
  await ensureSchema(c.env.DB);
  c.set('repos', createD1Repositories(c.env.DB));
  c.set('tz', c.env.CRM_TZ || DEFAULT_TZ);
  await next();
});

// API v2 принимает изменяющие запросы только со своего сайта.
app.use('/api/v2/*', async (c, next) => {
  if (MUTATING.has(c.req.method)) {
    const origin = c.req.header('Origin');
    if (origin && origin !== new URL(c.req.url).origin)
      throw new HttpError(HTTP_STATUS.FORBIDDEN, 'bad_origin');
  }
  await next();
});

app.route('/api/v2/leads', leadsV2);
app.route('/api/v2/sites', sitesV2);
app.all('/api/v2/*', (c) => c.json({ error: 'not_found' }, HTTP_STATUS.NOT_FOUND));
app.route('/api', legacyApi);
app.all('/api/*', (c) => c.json({ error: 'not_found' }, HTTP_STATUS.NOT_FOUND));

// Страницы и статика.
app.all('*', async (c) => {
  const url = new URL(c.req.url);
  const path = url.pathname;
  const authed = sameString(
    readCookie(c.req.header('Cookie'), SESSION_COOKIE),
    await sessionToken(c.env.CRM_PASSWORD),
  );
  if (!authed && !PUBLIC.has(path))
    return c.redirect(new URL('/login.html', url).toString(), HTTP_STATUS.FOUND);
  if (authed && path === '/login.html')
    return c.redirect(new URL('/', url).toString(), HTTP_STATUS.FOUND);

  // Главная ведёт в новую CRM. Старый интерфейс остаётся на /old.html на время перехода.
  if (path === '/') return c.redirect(new URL('/app/', url).toString(), HTTP_STATUS.FOUND);
  // Новая CRM на React (/app): адреса экранов без расширения отдают её index.html, дальше маршруты ведёт React.
  if (path === '/app') return c.redirect(new URL('/app/', url).toString(), HTTP_STATUS.FOUND);
  const isApp = path.startsWith('/app/');
  const appPage = isApp && !/\.[a-z0-9]+$/i.test(path);

  const assetUrl = new URL(url);
  if (appPage) assetUrl.pathname = '/app/index.html';
  const res = await c.env.ASSETS.fetch(new Request(assetUrl.toString(), c.req.raw));
  const h = new Headers(res.headers);
  h.set('X-Robots-Tag', 'noindex, nofollow');
  h.set('X-Frame-Options', 'DENY');
  if (path.endsWith('.html') || appPage) h.set('Cache-Control', 'no-store');
  // Файлы сборки с хешем в имени не меняются: их можно держать в кеше браузера.
  else if (path.startsWith('/app/assets/') && res.ok)
    h.set('Cache-Control', 'public, max-age=31536000, immutable');
  return new Response(res.body, { status: res.status, headers: h });
});

export default app;
