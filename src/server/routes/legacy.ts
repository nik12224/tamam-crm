/**
 * Старые эндпоинты для public/old.html: GET /api/leads|sites, PUT и DELETE /api/leads|sites/:id.
 * Формат ответов и ошибок прежний. Удалить после перехода на React.
 */
import { Hono } from 'hono';
import {
  legacyDocToLead,
  legacyDocToSite,
  leadToLegacyDoc,
  siteToLegacyDoc,
} from '../domain/legacy';
import type { TAppEnv } from '../env';
import { MAX_BODY } from '../validation/common';
import { HTTP_STATUS } from '../config/http';
import { LIMITS } from '../config/limits';

const COLS = new Set(['leads', 'sites']);

export const legacyApi = new Hono<TAppEnv>()
  .get('/:col', async (c) => {
    const col = c.req.param('col');
    if (!COLS.has(col)) return c.json({ error: 'not_found' }, HTTP_STATUS.NOT_FOUND);
    const { leads, history, sites } = c.var.repos;
    if (col === 'leads') {
      const [records, byLead] = await Promise.all([leads.list(), history.listAllGrouped()]);
      return c.json(
        records.map((r) => ({ id: r.id, data: leadToLegacyDoc(r, byLead.get(r.id) ?? []) })),
      );
    }
    return c.json((await sites.list()).map((s) => ({ id: s.id, data: siteToLegacyDoc(s) })));
  })

  .all('/:col/:id', async (c) => {
    const col = c.req.param('col');
    const id = c.req.param('id');
    if (!COLS.has(col)) return c.json({ error: 'not_found' }, HTTP_STATUS.NOT_FOUND);
    if (!id || id.length > LIMITS.ID) return c.json({ error: 'bad_id' }, HTTP_STATUS.BAD_REQUEST);
    const { leads, sites } = c.var.repos;

    if (c.req.method === 'PUT') {
      let data: unknown;
      try {
        data = await c.req.json();
      } catch {
        return c.json({ error: 'bad_json' }, HTTP_STATUS.BAD_REQUEST);
      }
      if (!data || typeof data !== 'object' || Array.isArray(data))
        return c.json({ error: 'bad_json' }, HTTP_STATUS.BAD_REQUEST);
      if (JSON.stringify(data).length > MAX_BODY)
        return c.json({ error: 'too_large' }, HTTP_STATUS.PAYLOAD_TOO_LARGE);
      const doc = data as Record<string, unknown>;
      const now = Date.now();
      if (col === 'leads') {
        // id уже занят чужим лидом (например, оба загрузили один файл): сохраняем под новым id
        const realId = (await leads.takenByOther(id)) ? crypto.randomUUID() : id;
        await leads.upsertReplacingHistory(
          legacyDocToLead(realId, doc, now, await leads.get(realId)),
        );
        return c.json({ ok: true, id: realId });
      }
      let leadId = doc.leadId ? String(doc.leadId) : null;
      if (leadId && !(await leads.exists(leadId))) leadId = null;
      const realId = (await sites.takenByOther(id)) ? crypto.randomUUID() : id;
      await sites.upsert(legacyDocToSite(realId, doc, leadId, now));
      return c.json({ ok: true, id: realId });
    }

    if (c.req.method === 'DELETE') {
      if (col === 'leads') await leads.delete([id]);
      else await sites.delete(id);
      return c.json({ ok: true });
    }
    return c.json({ error: 'method' }, HTTP_STATUS.METHOD_NOT_ALLOWED);
  });
