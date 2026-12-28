import { Hono, type Context } from 'hono';
import { readCookie } from '../auth/session';
import { findSession } from '../auth/store';
import { AUTH } from '../config/auth';
import { HTTP_STATUS } from '../config/http';
import { DEMO_SLUG_RE, isBotAgent, isMessengerNetwork } from '../domain/demoSlug';
import type { TAppEnv } from '../env';
import {
  recordDemoOpen,
  resolveDemoLink,
  type IResolvedDemo,
} from '../repositories/d1/demoRepository';
import { demoOpenCsp, demoOpenPage } from './demoOpenPage';

type TCtx = Context<TAppEnv, '/:slug'>;

const NO_INDEX = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

const missing = (c: TCtx) =>
  c.text('Ссылка не найдена', HTTP_STATUS.NOT_FOUND, {
    ...NO_INDEX,
    'Content-Type': 'text/plain; charset=utf-8',
  });

async function findDemo(c: TCtx): Promise<IResolvedDemo | null> {
  const slug = c.req.param('slug').toLowerCase();
  if (!DEMO_SLUG_RE.test(slug)) return null;
  const demo = await resolveDemoLink(c.env.DB, slug);
  return demo && /^https?:\/\//i.test(demo.url) ? demo : null;
}

/** Почему заход не считается открытием. null: похоже на живого лида. */
async function skipReason(c: TCtx): Promise<string | null> {
  if (c.req.method === 'HEAD') return 'head';
  if (isBotAgent(c.req.header('User-Agent'))) return 'bot';
  if (isMessengerNetwork(c.req.raw.cf?.asn)) return 'messenger';
  const token = readCookie(c.req.header('Cookie'), AUTH.COOKIE);
  return (await findSession(c.env.DB, token, Date.now())) ? 'owner' : null;
}

/** Строка для `wrangler tail`: по ней видно, кто приходит по ссылке. Без адреса и имени лида. */
const log = (c: TCtx, result: string) =>
  console.info(
    JSON.stringify({
      demo: c.req.method,
      result,
      asn: c.req.raw.cf?.asn ?? null,
      ua: c.req.header('User-Agent') ?? '',
    }),
  );

/**
 * Короткая ссылка для лида: /d/слово. Открывается без входа, сами демо менять не нужно.
 * GET ничего не записывает: робот Instagram скачивает ссылку сразу после отправки под видом браузера.
 * Живому посетителю отдаём страницу-мостик, её скрипт шлёт POST на этот же адрес и открывает демо.
 * Роботам, превью мессенджеров и вошедшему в CRM человеку: сразу переадресация, без записи.
 */
export const demoLinkRoute = new Hono<TAppEnv>()
  .get('/:slug', async (c) => {
    const demo = await findDemo(c);
    if (!demo) return missing(c);
    const skip = await skipReason(c);
    log(c, skip ?? 'page');
    if (skip) {
      const res = c.redirect(demo.url, HTTP_STATUS.FOUND);
      res.headers.set('X-Robots-Tag', NO_INDEX['X-Robots-Tag']);
      return res;
    }
    const nonce = crypto.randomUUID();
    return c.html(demoOpenPage(demo.url, nonce), HTTP_STATUS.OK, {
      ...NO_INDEX,
      'Content-Security-Policy': demoOpenCsp(nonce),
    });
  })
  .post('/:slug', async (c) => {
    const demo = await findDemo(c);
    if (!demo) return missing(c);
    const skip = await skipReason(c);
    log(c, skip ?? 'counted');
    if (!skip) await recordDemoOpen(c.env.DB, demo, Date.now());
    return c.body(null, HTTP_STATUS.NO_CONTENT);
  });
