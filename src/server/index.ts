/**
 * Tamam CRM на Cloudflare: Hono + D1 + статика из public/.
 * Вход по логину и паролю, у каждого человека свои сессии и свои лиды (таблицы users, sessions, колонка owner_id).
 * Секрет CRM_PASSWORD нужен один раз: им входит самый первый пользователь, пока в базе никого нет.
 *
 * /api/login, /api/logout   вход и выход
 * /api/me, /api/me/password, /api/me/logout-all   о себе, смена пароля, выход на всех устройствах
 * /api/v2/leads, /api/v2/sites   новый REST API (для React)
 * /api/leads, /api/sites   старый API для public/old.html
 * /api/ai/*, /mcp   доступ для нейросетей по токену (REST и MCP), /api/v2/ai   токены из CRM
 * /join/<код>, /api/invite/:code, /api/register   регистрация по ссылке-приглашению, /api/v2/invites   ссылки и люди (владелец)
 * /reset, /reset/<токен>, /api/recover, /api/reset   восстановление пароля без почты: по коду или по ссылке от владельца
 * /tg/webhook   бот Telegram, /api/v2/telegram   подключение своего Telegram
 * scheduled   раз в минуту: уведомления бота, когда CRM закрыта
 * /tg/app, /api/tg/login   CRM внутри Telegram: вход по подписи Telegram
 * /oauth/*, /.well-known/*   подключение нейросети кнопкой «Разрешить» (OAuth 2.1 + PKCE)
 */
import { Hono } from 'hono';
import { readCookie } from './auth/session';
import { findSession } from './auth/store';
import { AUTH } from './config/auth';
import { ensureSchema } from './db/schema';
import type { IEnv, TAppEnv } from './env';
import { HttpError } from './lib/http';
import { DEFAULT_TZ } from './lib/time';
import { createD1Repositories } from './repositories/d1';
import { meApi, publicAuth } from './routes/auth';
import { aiApi } from './routes/ai';
import { legacyApi } from './routes/legacy';
import { mcpApi } from './routes/mcp';
import { demoLinkRoute } from './routes/demoLink';
import { demoV2 } from './routes/v2/demo';
import { leadsV2 } from './routes/v2/leads';
import { aiTokensV2 } from './routes/v2/aiTokens';
import { changesV2 } from './routes/v2/changes';
import { adviceV2 } from './routes/v2/advice';
import { helperApi } from './routes/helper';
import { telegramWebhook } from './routes/telegram';
import { telegramApp } from './routes/telegramApp';
import { telegramV2 } from './routes/v2/telegram';
import { oauthApi, oauthWellKnown } from './routes/oauth';
import { funnelV2 } from './routes/v2/funnel';
import { invitesV2 } from './routes/v2/invites';
import { paymentsV2, projectsV2, tasksV2 } from './routes/v2/projects';
import { accessesV2, extrasV2, filesV2, renewalsV2 } from './routes/v2/extras';
import { sitesV2 } from './routes/v2/sites';
import { HTTP_STATUS } from './config/http';
import { LIMITS } from './config/limits';
import { TELEGRAM } from './config/telegram';
import { runNotifications } from './telegram/notify';

const PUBLIC = new Set([
  // программа-помощник «Совета»: в ней нет данных, качается командой из CRM
  '/helper/tamam-helper.mjs',
  '/login.html',
  '/logo.png',
  '/splash.gif',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-32.png',
  '/apple-touch-icon.png',
  '/icon-512.png',
]);
/** Файлы сборки React с хешем в имени: в них нет данных, поэтому их отдаём без входа (экономит запросы к базе). */
const PUBLIC_PREFIX = '/app/assets/';
/** Страница регистрации по ссылке-приглашению: /join/<код>. Открыта без входа, код проверяет API. */
const JOIN_PREFIX = '/join/';
const JOIN_PAGE = '/join.html';
/** «Забыли пароль»: /reset (по коду восстановления) и /reset/<токен> (ссылка от владельца). Открыта без входа. */
const RESET_PATH = '/reset';
const RESET_PAGE = '/reset.html';
/** До смены временного пароля работает только это. */
const BEFORE_PASSWORD_CHANGE = new Set(['/api/me', '/api/me/password', '/api/logout']);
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

app.use('*', async (c, next) => {
  await ensureSchema(c.env.DB);
  await next();
});

app.use('/api/*', async (c, next) => {
  await next();
  c.res.headers.set('Cache-Control', 'no-store');
});

// Нейросети входят по своему токену, а не по cookie: проверка сайта-источника им не нужна.
const TOKEN_AUTH_PREFIXES = ['/api/ai/', '/mcp', '/api/helper/'];

// Изменяющие запросы принимаем только со своего сайта (вход, смена пароля, данные).
app.use('/api/*', async (c, next) => {
  if (MUTATING.has(c.req.method) && !TOKEN_AUTH_PREFIXES.some((p) => c.req.path.startsWith(p))) {
    const origin = c.req.header('Origin');
    if (origin && origin !== new URL(c.req.url).origin)
      throw new HttpError(HTTP_STATUS.FORBIDDEN, 'bad_origin');
  }
  await next();
});

app.route('/api', publicAuth);
// CRM внутри Telegram: вход по подписи Telegram, поэтому до проверки сессии.
app.route('/api/tg', telegramApp);

// Какая сборка выложена: открыто без входа, в version.json нет ничего личного.
app.get('/api/version', async (c) => {
  const res = await c.env.ASSETS.fetch(new Request(new URL('/app/version.json', c.req.url)));
  if (!res.ok) return c.json({ error: 'not_found' }, HTTP_STATUS.NOT_FOUND);
  return c.json(await res.json());
});

// Нейросети: вход по токену (aiGuard), не по cookie. Должно стоять до проверки сессии ниже.
app.route('/api/ai', aiApi);
app.use('/mcp/*', async (c, next) => {
  await next();
  c.res.headers.set('Cache-Control', 'no-store');
});
app.route('/mcp', mcpApi);
// Вход нейросети по кнопке «Разрешить» (OAuth для MCP): адреса открыты, страница «Разрешить» сама проверяет вход.
app.route('/.well-known', oauthWellKnown);
app.route('/oauth', oauthApi);
// Помощник «Совета» на компьютере человека: вход по своему ключу, тоже до проверки сессии.
app.route('/api/helper', helperApi);
// Бот Telegram: запрос проверяется по секрету в заголовке.
app.route('/tg', telegramWebhook);

// Короткие ссылки на демо для лидов: открываются без входа.
app.use('/d/*', async (c, next) => {
  await next();
  c.res.headers.set('Cache-Control', 'no-store');
  c.res.headers.set('Referrer-Policy', 'no-referrer');
});
app.route('/d', demoLinkRoute);

// Всё остальное под /api только после входа. Дальше все данные запроса принадлежат этому человеку.
app.use('/api/*', async (c, next) => {
  const session = await findSession(
    c.env.DB,
    readCookie(c.req.header('Cookie'), AUTH.COOKIE),
    Date.now(),
  );
  if (!session) return c.json({ error: 'unauthorized' }, HTTP_STATUS.UNAUTHORIZED);
  if (session.user.mustChange && !BEFORE_PASSWORD_CHANGE.has(c.req.path))
    return c.json({ error: 'password_change_required' }, HTTP_STATUS.FORBIDDEN);
  c.set('user', session.user);
  c.set('sessionId', session.id);
  c.set('repos', createD1Repositories(c.env.DB, session.user.id));
  c.set('tz', c.env.CRM_TZ || DEFAULT_TZ);
  await next();
});

app.route('/api', meApi);

app.route('/api/v2/leads', leadsV2);
app.route('/api/v2/stages', funnelV2);
app.route('/api/v2/sites', sitesV2);
app.route('/api/v2/demo', demoV2);
app.route('/api/v2/ai', aiTokensV2);
app.route('/api/v2/changes', changesV2);
app.route('/api/v2/advice', adviceV2);
app.route('/api/v2/invites', invitesV2);
app.route('/api/v2/projects', projectsV2);
app.route('/api/v2/tasks', tasksV2);
app.route('/api/v2/payments', paymentsV2);
app.route('/api/v2/extras', extrasV2);
app.route('/api/v2/accesses', accessesV2);
app.route('/api/v2/renewals', renewalsV2);
app.route('/api/v2/files', filesV2);
app.route('/api/v2/telegram', telegramV2);
app.all('/api/v2/*', (c) => c.json({ error: 'not_found' }, HTTP_STATUS.NOT_FOUND));
app.route('/api', legacyApi);
app.all('/api/*', (c) => c.json({ error: 'not_found' }, HTTP_STATUS.NOT_FOUND));

// Страницы и статика.
app.all('*', async (c) => {
  const url = new URL(c.req.url);
  const path = url.pathname;
  // Сборка React и картинки отдаём без запроса к базе, страницы только после входа.
  const reset = path === RESET_PATH || path.startsWith(`${RESET_PATH}/`);
  const join = path.startsWith(JOIN_PREFIX) || reset;
  const tgApp = path === TELEGRAM.APP_PATH;
  const open = join || tgApp || (PUBLIC.has(path) && path !== '/login.html');
  const assets = path.startsWith(PUBLIC_PREFIX);
  const authed =
    open || assets
      ? false
      : !!(await findSession(
          c.env.DB,
          readCookie(c.req.header('Cookie'), AUTH.COOKIE),
          Date.now(),
        ));
  if (!authed && !PUBLIC.has(path) && !assets && !open)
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
  if (join) assetUrl.pathname = reset ? RESET_PAGE : JOIN_PAGE;
  if (tgApp) assetUrl.pathname = TELEGRAM.APP_PAGE;
  const res = await c.env.ASSETS.fetch(new Request(assetUrl.toString(), c.req.raw));
  const h = new Headers(res.headers);
  h.set('X-Robots-Tag', 'noindex, nofollow');
  // Браузерная версия Telegram открывает страницу во вложенном окне: пускаем туда только страницу входа,
  // она там не входит, а предлагает открыть CRM в отдельной вкладке. Сама CRM во вложенном окне не открывается.
  if (tgApp) h.set('Content-Security-Policy', TELEGRAM.APP_CSP);
  else h.set('X-Frame-Options', 'DENY');
  // Код приглашения или ссылки сброса стоит в адресе: наружу (шрифты и т. п.) адрес страницы не уходит.
  if (join || tgApp) h.set('Referrer-Policy', 'same-origin');
  if (path.endsWith('.html') || path === '/app/version.json' || appPage || join || tgApp)
    h.set('Cache-Control', 'no-store');
  // Файлы сборки с хешем в имени не меняются: их можно держать в кеше браузера.
  else if (path.startsWith('/app/assets/') && res.ok)
    h.set('Cache-Control', 'public, max-age=31536000, immutable');
  return new Response(res.body, { status: res.status, headers: h });
});

/** Раз в минуту (wrangler.jsonc, triggers): уведомления бота, когда CRM закрыта. */
async function scheduled(_: ScheduledController, env: IEnv): Promise<void> {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  try {
    await runNotifications({ db: env.DB, token, tz: env.CRM_TZ || DEFAULT_TZ });
  } catch (err) {
    // сразу после выкладки новых таблиц может ещё не быть: создаём, следующая проверка их увидит
    console.error('notify', err instanceof Error ? err.message : 'error');
    await ensureSchema(env.DB);
  }
}

export default Object.assign(app, { scheduled });
