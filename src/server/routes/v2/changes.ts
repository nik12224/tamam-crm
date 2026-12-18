import { Hono } from 'hono';
import type { TAppEnv } from '../../env';

/**
 * Живое обновление экрана: страница раз в несколько секунд спрашивает номер версии своих данных.
 * Одна строка из D1 вместо всего списка лидов; список перечитывается, только когда номер вырос.
 */
export const changesV2 = new Hono<TAppEnv>().get('/', async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json({ version: await c.var.repos.changes.version() });
});
