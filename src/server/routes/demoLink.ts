import { Hono } from 'hono';
import { readCookie } from '../auth/session';
import { findSession } from '../auth/store';
import { AUTH } from '../config/auth';
import { HTTP_STATUS } from '../config/http';
import { DEMO_SLUG_RE, isBotAgent } from '../domain/demoSlug';
import type { TAppEnv } from '../env';
import { recordDemoOpen, resolveDemoLink } from '../repositories/d1/demoRepository';

/**
 * Короткая ссылка для лида: /d/слово. Открывается без входа. Записывает открытие и переадресует
 * на настоящее демо, поэтому сами демо менять не нужно.
 * Не считаем: роботов и превью мессенджеров, повторы за несколько минут и заходы вошедшего в CRM человека.
 */
export const demoLinkRoute = new Hono<TAppEnv>().get('/:slug', async (c) => {
  const slug = c.req.param('slug').toLowerCase();
  const noStore = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  const missing = () =>
    c.text('Ссылка не найдена', HTTP_STATUS.NOT_FOUND, {
      ...noStore,
      'Content-Type': 'text/plain; charset=utf-8',
    });
  if (!DEMO_SLUG_RE.test(slug)) return missing();
  const demo = await resolveDemoLink(c.env.DB, slug);
  if (!demo || !/^https?:\/\//i.test(demo.url)) return missing();

  const ua = c.req.header('User-Agent');
  const me = await findSession(
    c.env.DB,
    readCookie(c.req.header('Cookie'), AUTH.COOKIE),
    Date.now(),
  );
  // Считаем только настоящее открытие страницы (GET): проверялки ссылок и превью шлют HEAD.
  const counts = c.req.method === 'GET' && !isBotAgent(ua) && !me;
  if (counts) await recordDemoOpen(c.env.DB, demo, Date.now());

  const res = c.redirect(demo.url, HTTP_STATUS.FOUND);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
});
