import { Hono } from 'hono';
import { HTTP_STATUS } from '../../config/http';
import type { TAppEnv } from '../../env';
import { changeDemoSlug, ensureDemoLink } from '../../services/demoLinks';
import { idSchema, parseBody, parseValue } from '../../validation/common';
import { demoLinkCreateSchema, demoLinkPatchSchema, demoOpensQuery } from '../../validation/demo';

/** Короткие ссылки на демо и открытия. Сами заходы по ссылке принимает routes/demoLink.ts. */
export const demoV2 = new Hono<TAppEnv>()
  .get('/links', async (c) => c.json({ items: await c.var.repos.demo.stats() }))

  // Создаёт ссылку, если её нет, и возвращает слово.
  .post('/links', async (c) => {
    const { siteId } = await parseBody(c, demoLinkCreateSchema);
    const slug = await ensureDemoLink(c.var.repos, siteId, Date.now());
    return c.json({ slug }, HTTP_STATUS.CREATED);
  })

  .patch('/links/:siteId', async (c) => {
    const siteId = parseValue(idSchema, c.req.param('siteId'));
    const { slug } = await parseBody(c, demoLinkPatchSchema);
    await changeDemoSlug(c.var.repos, siteId, slug);
    return c.json({ slug });
  })

  .delete('/links/:siteId', async (c) => {
    await c.var.repos.demo.remove(parseValue(idSchema, c.req.param('siteId')));
    return c.json({ ok: true });
  })

  .get('/opens', async (c) => {
    const { from } = parseValue(demoOpensQuery, c.req.query());
    return c.json({ items: await c.var.repos.demo.opensSince(from) });
  });
