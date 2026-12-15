import { Hono } from 'hono';
import type { ISiteRecord } from '../../domain/site';
import { HttpError, notFound } from '../../lib/http';
import type { IRepositories } from '../../repositories/types';
import type { TAppEnv } from '../../env';
import { idSchema, parseBody, parseValue } from '../../validation/common';
import { siteCreateSchema, sitePatchSchema } from '../../validation/site';
import { HTTP_STATUS } from '../../config/http';

async function checkLead(repos: IRepositories, leadId: string | null | undefined): Promise<void> {
  if (leadId && !(await repos.leads.exists(leadId))) {
    throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'validation', {
      fields: [{ path: 'leadId', message: 'Лид не найден' }],
    });
  }
}

export const sitesV2 = new Hono<TAppEnv>()
  .get('/', async (c) => c.json({ items: await c.var.repos.sites.list() }))

  .post('/', async (c) => {
    const input = await parseBody(c, siteCreateSchema);
    await checkLead(c.var.repos, input.leadId);
    const now = Date.now();
    const site: ISiteRecord = {
      id: crypto.randomUUID(),
      leadId: input.leadId ?? null,
      title: input.title,
      kind: input.kind ?? 'demo',
      url: input.url ?? '',
      city: input.city ?? '',
      niche: input.niche ?? '',
      note: input.note ?? '',
      created: now,
      updated: now,
    };
    await c.var.repos.sites.upsert(site);
    return c.json({ site }, HTTP_STATUS.CREATED);
  })

  .patch('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const patch = await parseBody(c, sitePatchSchema);
    const current = await c.var.repos.sites.get(id);
    if (!current) throw notFound();
    await checkLead(c.var.repos, patch.leadId);
    const site: ISiteRecord = { ...current, ...patch, updated: Date.now() };
    await c.var.repos.sites.upsert(site);
    return c.json({ site });
  })

  .delete('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await c.var.repos.sites.get(id))) throw notFound();
    await c.var.repos.sites.delete(id);
    return c.json({ ok: true });
  });
