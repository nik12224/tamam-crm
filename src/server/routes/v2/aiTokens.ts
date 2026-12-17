/** Управление токенами нейросетей из CRM: вход по обычной сессии, а не по токену. */
import { Hono } from 'hono';
import {
  createAiToken,
  listAiLog,
  listAiTokens,
  revokeAiToken,
  setAiTokenPermissions,
  type IAiToken,
} from '../../auth/aiStore';
import { AI } from '../../config/ai';
import { HTTP_STATUS } from '../../config/http';
import type { TAppEnv } from '../../env';
import { HttpError, notFound } from '../../lib/http';
import { idSchema, parseBody, parseValue } from '../../validation/common';
import { aiTokenCreateSchema, aiTokenPermissionsSchema } from '../../validation/ai';

const toDto = (t: IAiToken) => ({
  id: t.id,
  name: t.name,
  kind: t.kind,
  permissions: t.permissions,
  created: t.created,
  lastUsed: t.lastUsed,
});

export const aiTokensV2 = new Hono<TAppEnv>()
  .get('/tokens', async (c) =>
    c.json({ items: (await listAiTokens(c.env.DB, c.var.user.id)).map(toDto) }),
  )

  // Сам токен возвращается один раз, потом его не показать: в базе только хеш.
  .post('/tokens', async (c) => {
    const input = await parseBody(c, aiTokenCreateSchema);
    const owner = c.var.user.id;
    if ((await listAiTokens(c.env.DB, owner)).length >= AI.MAX_TOKENS)
      throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'too_many_tokens');
    const { token, record } = await createAiToken(
      c.env.DB,
      { ownerId: owner, ...input },
      Date.now(),
    );
    return c.json({ token, item: toDto(record) }, HTTP_STATUS.CREATED);
  })

  // Поменять галочки у существующего токена: ссылка подключения не меняется.
  .patch('/tokens/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const { permissions } = await parseBody(c, aiTokenPermissionsSchema);
    const item = await setAiTokenPermissions(c.env.DB, c.var.user.id, id, permissions);
    if (!item) throw notFound();
    return c.json({ item: toDto(item) });
  })

  .delete('/tokens/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await revokeAiToken(c.env.DB, c.var.user.id, id))) throw notFound();
    return c.json({ ok: true });
  })

  .get('/log', async (c) => c.json({ items: await listAiLog(c.env.DB, c.var.user.id) }));
