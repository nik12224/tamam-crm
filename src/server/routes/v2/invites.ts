/** Приглашения и люди: только для владельца CRM (самый первый человек в базе). */
import { Hono } from 'hono';
import {
  countOpenInvites,
  createInvite,
  disableInvite,
  isOwner,
  listInvites,
  listPeople,
  personForReset,
  setPersonDisabled,
} from '../../auth/inviteStore';
import { createReset } from '../../auth/recoveryStore';
import { HTTP_STATUS } from '../../config/http';
import { INVITE } from '../../config/invite';
import type { TAppEnv } from '../../env';
import { HttpError, notFound } from '../../lib/http';
import { idSchema, parseBody, parseValue } from '../../validation/common';
import { inviteCreateSchema, personDisableSchema } from '../../validation/invite';

export const invitesV2 = new Hono<TAppEnv>()
  .use('*', async (c, next) => {
    if (!(await isOwner(c.env.DB, c.var.user.id)))
      throw new HttpError(HTTP_STATUS.FORBIDDEN, 'owner_only');
    await next();
  })

  .get('/', async (c) => c.json({ items: await listInvites(c.env.DB, c.var.user.id) }))

  .post('/', async (c) => {
    const input = await parseBody(c, inviteCreateSchema);
    const now = Date.now();
    if ((await countOpenInvites(c.env.DB, c.var.user.id, now)) >= INVITE.MAX_ACTIVE)
      throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'too_many_invites');
    const item = await createInvite(c.env.DB, c.var.user.id, input, now);
    return c.json({ item }, HTTP_STATUS.CREATED);
  })

  .delete('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await disableInvite(c.env.DB, c.var.user.id, id))) throw notFound();
    return c.json({ ok: true });
  })

  .get('/people', async (c) => c.json({ items: await listPeople(c.env.DB, c.var.user.id) }))

  .patch('/people/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const { disabled } = await parseBody(c, personDisableSchema);
    if (!(await setPersonDisabled(c.env.DB, c.var.user.id, id, disabled, Date.now())))
      throw notFound();
    return c.json({ ok: true });
  })

  // Человек забыл пароль и потерял код: владелец создаёт одноразовую ссылку и отправляет её сам.
  // Пароль человека владелец не видит и не задаёт. Прежняя ссылка этого человека перестаёт работать.
  .post('/people/:id/reset', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await personForReset(c.env.DB, c.var.user.id, id))) throw notFound();
    const reset = await createReset(c.env.DB, id, Date.now());
    return c.json(reset, HTTP_STATUS.CREATED);
  });
