import { Hono } from 'hono';
import type { SiteRecord } from '../../domain/site';
import { HttpError, notFound } from '../../lib/http';
import type { Repositories } from '../../repositories/types';
import type { AppEnv } from '../../env';
import { idSchema, parseBody, parseValue } from '../../validation/common';
import { siteCreateSchema, sitePatchSchema } from '../../validation/site';

async function checkLead(repos: Repositories, leadId: string | null | undefined): Promise<void> {
  if (leadId && !(await repos.leads.exists(leadId))) {
    throw new HttpError(422, 'validation', { fields: [{ path: 'leadId', message: 'Лид не найден' }] });
  }
}

export const sitesV2 = new Hono<AppEnv>()
  .get('/', async (c) => c.json({ items: await c.var.repos.sites.list() }))

  .post('/', async (c) => {
    const input = await parseBody(c, siteCreateSchema);
    await checkLead(c.var.repos, input.leadId);
    const now = Date.now();
    const site: SiteRecord = {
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
    return c.json({ site }, 201);
  })

  .patch('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const patch = await parseBody(c, sitePatchSchema);
    const current = await c.var.repos.sites.get(id);
    if (!current) throw notFound();
    await checkLead(c.var.repos, patch.leadId);
    const site: SiteRecord = { ...current, ...patch, updated: Date.now() };
    await c.var.repos.sites.upsert(site);
    return c.json({ site });
  })

  .delete('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await c.var.repos.sites.get(id))) throw notFound();
    await c.var.repos.sites.delete(id);
    return c.json({ ok: true });
  });
