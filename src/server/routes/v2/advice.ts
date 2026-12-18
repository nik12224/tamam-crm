/** «Совет» из CRM: попросить совет по лиду, посмотреть его, завести и отключить помощника. Вход по сессии. */
import { Hono } from 'hono';
import {
  createHelper,
  isOnline,
  listHelpers,
  revokeHelper,
  type IHelper,
} from '../../auth/helperStore';
import { ADVICE } from '../../config/advice';
import { HTTP_STATUS } from '../../config/http';
import type { TAppEnv } from '../../env';
import { HttpError, notFound } from '../../lib/http';
import { requestAdvice } from '../../services/advice';
import { helperCreateSchema } from '../../validation/advice';
import { idSchema, parseBody, parseValue } from '../../validation/common';

const helperDto = (h: IHelper, now: number) => ({
  id: h.id,
  name: h.name,
  created: h.created,
  lastSeen: h.lastSeen,
  online: isOnline(h, now),
});

/** Есть ли помощник и онлайн ли хоть один. */
async function helperState(db: D1Database, ownerId: string, now: number) {
  const items = await listHelpers(db, ownerId);
  return { has: items.length > 0, online: items.some((h) => isOnline(h, now)) };
}

export const adviceV2 = new Hono<TAppEnv>()
  .get('/helpers', async (c) => {
    const now = Date.now();
    const items = await listHelpers(c.env.DB, c.var.user.id);
    return c.json({ items: items.map((h) => helperDto(h, now)) });
  })

  .post('/helpers', async (c) => {
    const { name } = await parseBody(c, helperCreateSchema);
    const owner = c.var.user.id;
    if ((await listHelpers(c.env.DB, owner)).length >= ADVICE.MAX_HELPERS)
      throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'too_many_helpers');
    const now = Date.now();
    const { token, helper } = await createHelper(c.env.DB, owner, name, now);
    return c.json({ token, item: helperDto(helper, now) }, HTTP_STATUS.CREATED);
  })

  .delete('/helpers/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await revokeHelper(c.env.DB, c.var.user.id, id))) throw notFound();
    return c.json({ ok: true });
  })

  // Последний совет по лиду и состояние помощника.
  .get('/lead/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await c.var.repos.leads.exists(id))) throw notFound();
    const [advice, helper] = await Promise.all([
      c.var.repos.advice.latest(id),
      helperState(c.env.DB, c.var.user.id, Date.now()),
    ]);
    return c.json({ advice, helper });
  })

  .post('/lead/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const now = Date.now();
    const advice = await requestAdvice({
      db: c.env.DB,
      repos: c.var.repos,
      ownerId: c.var.user.id,
      leadId: id,
      now,
      tz: c.var.tz,
    });
    return c.json(
      { advice, helper: await helperState(c.env.DB, c.var.user.id, now) },
      HTTP_STATUS.CREATED,
    );
  });
