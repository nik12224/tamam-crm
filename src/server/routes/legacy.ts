/**
 * Старые эндпоинты для public/index.html: GET /api/leads|sites, PUT и DELETE /api/leads|sites/:id.
 * Формат ответов и ошибок прежний. Удалить после перехода на React.
 */
import { Hono } from 'hono';
import { legacyDocToLead, legacyDocToSite, leadToLegacyDoc, siteToLegacyDoc } from '../domain/legacy';
import type { AppEnv } from '../env';
import { MAX_BODY } from '../validation/common';

const COLS = new Set(['leads', 'sites']);

export const legacyApi = new Hono<AppEnv>()
  .get('/:col', async (c) => {
    const col = c.req.param('col');
    if (!COLS.has(col)) return c.json({ error: 'not_found' }, 404);
    const { leads, history, sites } = c.var.repos;
    if (col === 'leads') {
      const [records, byLead] = await Promise.all([leads.list(), history.listAllGrouped()]);
      return c.json(records.map((r) => ({ id: r.id, data: leadToLegacyDoc(r, byLead.get(r.id) ?? []) })));
    }
    return c.json((await sites.list()).map((s) => ({ id: s.id, data: siteToLegacyDoc(s) })));
  })

  .all('/:col/:id', async (c) => {
    const col = c.req.param('col');
    const id = c.req.param('id');
    if (!COLS.has(col)) return c.json({ error: 'not_found' }, 404);
    if (!id || id.length > 120) return c.json({ error: 'bad_id' }, 400);
    const { leads, sites } = c.var.repos;

    if (c.req.method === 'PUT') {
      let data: unknown;
      try {
        data = await c.req.json();
      } catch {
        return c.json({ error: 'bad_json' }, 400);
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return c.json({ error: 'bad_json' }, 400);
      if (JSON.stringify(data).length > MAX_BODY) return c.json({ error: 'too_large' }, 413);
      const doc = data as Record<string, unknown>;
      const now = Date.now();
      if (col === 'leads') {
        await leads.upsertReplacingHistory(legacyDocToLead(id, doc, now, await leads.get(id)));
      } else {
        let leadId = doc.leadId ? String(doc.leadId) : null;
        if (leadId && !(await leads.exists(leadId))) leadId = null;
        await sites.upsert(legacyDocToSite(id, doc, leadId, now));
      }
      return c.json({ ok: true });
    }

    if (c.req.method === 'DELETE') {
      if (col === 'leads') await leads.delete([id]);
      else await sites.delete(id);
      return c.json({ ok: true });
    }
    return c.json({ error: 'method' }, 405);
  });
