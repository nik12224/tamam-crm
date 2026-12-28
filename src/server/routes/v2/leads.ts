import { Hono } from 'hono';
import { toLeadDto } from '../../domain/leadDto';
import { notFound } from '../../lib/http';
import { historyStamp } from '../../lib/time';
import {
  createLead,
  patchLead,
  scheduleNote,
  type IChangeContext,
} from '../../services/leadService';
import type { TAppEnv } from '../../env';
import type { IRepositories } from '../../repositories/types';
import { offStage, onStage } from '../../services/funnel';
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
import { finishStep, touchedLeadIds } from '../../services/touches';

const ctxOf = async (v: { repos: IRepositories; tz: string }): Promise<IChangeContext> => ({
  now: Date.now(),
  stamp: historyStamp(v.tz),
  stages: (await v.repos.funnel.get()).stages,
});

export const leadsV2 = new Hono<TAppEnv>()
  .get('/', async (c) => {
    const query = parseValue(leadListQuery, c.req.query());
    const [all, funnel] = await Promise.all([
      c.var.repos.leads.list({ q: query.q || undefined }),
      c.var.repos.funnel.get(),
    ]);
    const items = query.stage ? onStage(all, query.stage, funnel.stages) : all;
    // стадии едут вместе с лидами: на экране они всегда подходят друг другу
    return c.json({ items: items.map((l) => toLeadDto(l, funnel.stages)), funnel });
  })

  .post('/', async (c) => {
    const input = await parseBody(c, leadCreateSchema);
    const ctx = await ctxOf(c.var);
    const change = createLead(crypto.randomUUID(), input, ctx);
    await assertNoDuplicate(c.var.repos.leads, change.record, { allow: input.allowDuplicate });
    await c.var.repos.leads.create(change);
    return c.json({ lead: toLeadDto(change.record, ctx.stages) }, HTTP_STATUS.CREATED);
  })

  .post('/bulk', async (c) => {
    const input = await parseBody(c, bulkSchema);
    const { leads } = c.var.repos;
    if (input.action === 'delete') {
      await leads.delete(input.ids);
      return c.json({ ok: true, affected: input.ids.length });
    }
    const ctx = await ctxOf(c.var);
    const found = await leads.getMany(input.ids);
    const changes =
      input.action === 'stage'
        ? offStage(found, input.stage, ctx.stages).map((l) =>
            patchLead(l, { stage: input.stage }, ctx),
          )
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
    const [lead, funnel] = await Promise.all([c.var.repos.leads.get(id), c.var.repos.funnel.get()]);
    if (!lead) throw notFound();
    const history = await c.var.repos.history.listByLead(id);
    return c.json({ lead: toLeadDto(lead, funnel.stages), history });
  })

  .patch('/:id', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const patch = await parseBody(c, leadPatchSchema);
    const current = await c.var.repos.leads.get(id);
    if (!current) throw notFound();
    const ctx = await ctxOf(c.var);
    const change = patchLead(current, patch, ctx);
    await assertNoDuplicate(c.var.repos.leads, change.record, {
      allow: patch.allowDuplicate,
      current,
    });
    await c.var.repos.leads.save([change]);
    await c.var.repos.touches.add(
      touchedLeadIds([{ before: current, after: change.record }]),
      Date.now(),
    );
    return c.json({ lead: toLeadDto(change.record, ctx.stages) });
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
    const ctx = await ctxOf(c.var);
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
    const ctx = await ctxOf(c.var);
    const change = await finishStep(c.var.repos, current, input, ctx);
    return c.json({
      lead: toLeadDto(change.record, ctx.stages),
      history: await c.var.repos.history.listByLead(id),
    });
  });
