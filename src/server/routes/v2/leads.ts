import { Hono } from 'hono';
import { toLeadDto } from '../../domain/leadDto';
import { DB_STAGES, normalizeStage } from '../../domain/stages';
import { notFound } from '../../lib/http';
import { historyStamp } from '../../lib/time';
import {
  completeStep,
  createLead,
  patchLead,
  scheduleNote,
  type IChangeContext,
} from '../../services/leadService';
import type { TAppEnv } from '../../env';
import { idSchema, parseBody, parseValue } from '../../validation/common';
import {
  bulkSchema,
  completeStepSchema,
  leadCreateSchema,
  leadListQuery,
  leadPatchSchema,
  noteSchema,
  touchesQuery,
} from '../../validation/lead';
import { HTTP_STATUS } from '../../config/http';
import { assertNoDuplicate } from '../../services/duplicates';
import { touchedLeadIds } from '../../services/touches';

const ctxOf = (tz: string): IChangeContext => ({ now: Date.now(), stamp: historyStamp(tz) });

export const leadsV2 = new Hono<TAppEnv>()
  .get('/', async (c) => {
    const query = parseValue(leadListQuery, c.req.query());
    const stages = query.stage
      ? DB_STAGES.filter((s) => normalizeStage(s) === query.stage)
      : undefined;
    const items = await c.var.repos.leads.list({ stages, q: query.q || undefined });
    return c.json({ items: items.map(toLeadDto) });
  })

  .post('/', async (c) => {
    const input = await parseBody(c, leadCreateSchema);
    const change = createLead(crypto.randomUUID(), input, ctxOf(c.var.tz));
    await assertNoDuplicate(c.var.repos.leads, change.record, { allow: input.allowDuplicate });
    await c.var.repos.leads.create(change);
    return c.json({ lead: toLeadDto(change.record) }, HTTP_STATUS.CREATED);
  })

  .post('/bulk', async (c) => {
    const input = await parseBody(c, bulkSchema);
    const { leads } = c.var.repos;
    if (input.action === 'delete') {
      await leads.delete(input.ids);
      return c.json({ ok: true, affected: input.ids.length });
    }
    const ctx = ctxOf(c.var.tz);
    const found = await leads.getMany(input.ids);
    const changes =
      input.action === 'stage'
        ? found
            .filter((l) => l.stage !== input.stage)
            .map((l) => patchLead(l, { stage: input.stage }, ctx))
        : input.action === 'confirm'
          ? found
              .filter((l) => l.extra.aiFound)
              .map((l) =>
                patchLead(l, { extra: { aiFound: null } }, ctx, [
                  { at: ctx.stamp, text: 'Проверено: лид подтверждён' },
                ]),
              )
          : found.map((l) =>
              patchLead(l, { nextDate: input.date, nextTime: input.time ?? l.nextTime }, ctx, [
                scheduleNote(input.date, input.time, ctx),
              ]),
            );
    await leads.save(changes);
    if (input.action === 'stage') {
      const before = new Map(found.map((l) => [l.id, l]));
      const touched = touchedLeadIds(
        changes.flatMap((ch) => {
          const b = before.get(ch.record.id);
          return b ? [{ before: b, after: ch.record }] : [];
        }),
      );
      await c.var.repos.touches.add(touched, ctx.now);
    }
    return c.json({ ok: true, affected: changes.length });
  })

  // Касания за день: from это начало дня по часам человека (мс), интерфейс считает его сам.
  .get('/touches', async (c) => {
    const { from } = parseValue(touchesQuery, c.req.query());
    return c.json({ items: await c.var.repos.touches.since(from) });
  })

  .get('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const lead = await c.var.repos.leads.get(id);
    if (!lead) throw notFound();
    const history = await c.var.repos.history.listByLead(id);
    return c.json({ lead: toLeadDto(lead), history });
  })

  .patch('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const patch = await parseBody(c, leadPatchSchema);
    const current = await c.var.repos.leads.get(id);
    if (!current) throw notFound();
    const change = patchLead(current, patch, ctxOf(c.var.tz));
    await assertNoDuplicate(c.var.repos.leads, change.record, {
      allow: patch.allowDuplicate,
      current,
    });
    await c.var.repos.leads.save([change]);
    await c.var.repos.touches.add(
      touchedLeadIds([{ before: current, after: change.record }]),
      Date.now(),
    );
    return c.json({ lead: toLeadDto(change.record) });
  })

  .delete('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await c.var.repos.leads.exists(id))) throw notFound();
    await c.var.repos.leads.delete([id]);
    return c.json({ ok: true });
  })

  .get('/:id/history', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    if (!(await c.var.repos.leads.exists(id))) throw notFound();
    return c.json({ items: await c.var.repos.history.listByLead(id) });
  })

  .post('/:id/notes', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const { text } = await parseBody(c, noteSchema);
    const current = await c.var.repos.leads.get(id);
    if (!current) throw notFound();
    const ctx = ctxOf(c.var.tz);
    // Заметка не меняет полей, но обновляет время лида и, при старой стадии, переводит её в новую воронку.
    const change = patchLead(current, {}, ctx, [{ at: ctx.stamp, text }]);
    await c.var.repos.leads.save([change]);
    return c.json({ items: await c.var.repos.history.listByLead(id) }, HTTP_STATUS.CREATED);
  })

  // «✓ Готово»: итог шага в историю и новый шаг (или пауза, отказ) одной транзакцией.
  .post('/:id/complete-step', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const input = await parseBody(c, completeStepSchema);
    const current = await c.var.repos.leads.get(id);
    if (!current) throw notFound();
    const ctx = ctxOf(c.var.tz);
    const change = completeStep(current, input, ctx);
    await c.var.repos.leads.save([change]);
    await c.var.repos.touches.add(
      touchedLeadIds([
        { before: current, after: change.record, doneStepType: current.nextActionType },
      ]),
      ctx.now,
    );
    return c.json({
      lead: toLeadDto(change.record),
      history: await c.var.repos.history.listByLead(id),
    });
  });
