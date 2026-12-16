/**
 * Действия нейросети над лидами. Одни и те же для REST (/api/ai) и MCP (/mcp):
 * права, проверки, пометка «(ИИ: Имя)» в истории и журнал живут здесь, а не в роутах.
 * Удаления нет. Все записи идут через те же правила, что и из интерфейса.
 */
import { addAiLog, type IAiToken } from '../auth/aiStore';
import { AI, AI_PERMISSION_LABELS, type TAiPermission } from '../config/ai';
import { HTTP_STATUS } from '../config/http';
import { toLeadDto, type TLeadDto } from '../domain/leadDto';
import { DB_STAGES, normalizeStage, STAGE_LABELS, type TStage } from '../domain/stages';
import { HttpError, notFound } from '../lib/http';
import { historyStamp, shortDate } from '../lib/time';
import type { ILeadChange, IRepositories } from '../repositories/types';
import { assertNoDuplicate } from './duplicates';
import { createLead, patchLead, type IChangeContext } from './leadService';
import type { TLeadCreateInput } from '../validation/lead';
import type { TAiEditInput, TAiNextInput } from '../validation/ai';

export interface IAiContext {
  db: D1Database;
  repos: IRepositories;
  tz: string;
  token: IAiToken;
}

const tag = (ctx: IAiContext): string => ` (ИИ: ${ctx.token.name})`;
const changeCtx = (ctx: IAiContext): IChangeContext => ({
  now: Date.now(),
  stamp: historyStamp(ctx.tz),
});

/** Все записи в истории от нейросети подписываем: видно, кто это написал. */
const marked = (change: ILeadChange, ctx: IAiContext): ILeadChange => ({
  record: change.record,
  history: change.history.map((h) => ({ ...h, text: `${h.text}${tag(ctx)}` })),
});

export function need(ctx: IAiContext, permission: TAiPermission): void {
  if (ctx.token.permissions.includes(permission)) return;
  throw new HttpError(HTTP_STATUS.FORBIDDEN, 'no_permission', {
    permission,
    message: `Этой нейросети не разрешено ${AI_PERMISSION_LABELS[permission]}. Разрешение включается в CRM: Настройки, Нейросети.`,
  });
}

const log = (ctx: IAiContext, action: string, leadId: string, summary: string) =>
  addAiLog(ctx.db, { token: ctx.token, at: Date.now(), action, leadId, summary });

/** Лид для нейросети: только нужное, без служебных полей. */
export interface IAiLead {
  id: string;
  name: string;
  phone: string;
  city: string;
  niche: string;
  stage: TStage;
  stageLabel: string;
  next: string;
  nextDate: string;
  nextTime: string;
  nextActionOwner: string;
  last: string;
  decided: string;
  waits: string;
  pains: string;
  offer: string;
  amount: string;
  links: string[];
  updated: number;
}

export function toAiLead(l: TLeadDto): IAiLead {
  return {
    id: l.id,
    name: l.name,
    phone: l.phone,
    city: l.city,
    niche: l.niche,
    stage: l.stage,
    stageLabel: STAGE_LABELS[l.stage],
    next: l.next,
    nextDate: l.nextDate,
    nextTime: l.nextTime,
    nextActionOwner: l.nextActionOwner,
    last: l.last,
    decided: l.decided,
    waits: l.waits,
    pains: l.pains,
    offer: l.offer,
    amount: l.amount,
    links: l.links,
    updated: l.updated,
  };
}

async function load(ctx: IAiContext, id: string) {
  const lead = await ctx.repos.leads.get(id);
  if (!lead) throw notFound();
  return lead;
}

export async function listLeads(
  ctx: IAiContext,
  q: { q?: string | undefined; stage?: TStage | undefined; limit?: number | undefined },
) {
  need(ctx, 'read');
  const stages = q.stage ? DB_STAGES.filter((s) => normalizeStage(s) === q.stage) : undefined;
  const all = await ctx.repos.leads.list({ stages, q: q.q || undefined });
  const items = all.slice(0, q.limit ?? AI.LIST_DEFAULT).map((r) => toAiLead(toLeadDto(r)));
  return { items, total: all.length };
}

export async function getLead(ctx: IAiContext, id: string) {
  need(ctx, 'read');
  const lead = await load(ctx, id);
  const history = await ctx.repos.history.listByLead(id);
  return { lead: toAiLead(toLeadDto(lead)), history: history.slice(-AI.HISTORY_TAIL) };
}

export async function createLeadAi(ctx: IAiContext, input: TLeadCreateInput) {
  need(ctx, 'create');
  const cx = changeCtx(ctx);
  const change = marked(createLead(crypto.randomUUID(), input, cx), ctx);
  await assertNoDuplicate(ctx.repos.leads, change.record, { allow: input.allowDuplicate });
  await ctx.repos.leads.create(change);
  await log(ctx, 'create', change.record.id, `Создан лид «${change.record.name}»`);
  return { lead: toAiLead(toLeadDto(change.record)) };
}

export async function addNote(ctx: IAiContext, id: string, text: string) {
  need(ctx, 'note');
  const current = await load(ctx, id);
  const cx = changeCtx(ctx);
  const change = patchLead(current, {}, cx, [{ at: cx.stamp, text: `${text}${tag(ctx)}` }]);
  await ctx.repos.leads.save([change]);
  await log(ctx, 'note', id, `Заметка: ${text}`);
  return { ok: true };
}

export async function changeStage(ctx: IAiContext, id: string, stage: TStage) {
  need(ctx, 'stage');
  const current = await load(ctx, id);
  const before = normalizeStage(current.stage);
  const change = marked(patchLead(current, { stage }, changeCtx(ctx)), ctx);
  await ctx.repos.leads.save([change]);
  await log(ctx, 'stage', id, `Стадия: ${STAGE_LABELS[before]} → ${STAGE_LABELS[stage]}`);
  return { lead: toAiLead(toLeadDto(change.record)) };
}

const stepText = (n: TAiNextInput): string =>
  `${n.text}${n.date ? ` до ${shortDate(n.date)}${n.time ? ` ${n.time}` : ''}` : ''}`;

/** Предложение шага: только запись в истории, сам шаг не меняется. Решает человек. */
export async function suggestNext(ctx: IAiContext, id: string, input: TAiNextInput) {
  need(ctx, 'note');
  const current = await load(ctx, id);
  const cx = changeCtx(ctx);
  const note = `Предлагает следующий шаг: ${stepText(input)}${tag(ctx)}`;
  await ctx.repos.leads.save([patchLead(current, {}, cx, [{ at: cx.stamp, text: note }])]);
  await log(ctx, 'suggest_next', id, note);
  return { ok: true, applied: false, message: 'Предложение записано в историю лида.' };
}

/** Ставит шаг сам. Нужно отдельное разрешение. */
export async function setNext(ctx: IAiContext, id: string, input: TAiNextInput) {
  need(ctx, 'next');
  const current = await load(ctx, id);
  const cx = changeCtx(ctx);
  const change = marked(
    patchLead(
      current,
      {
        next: input.text,
        nextDate: input.date ?? '',
        nextTime: input.time ?? '',
        nextActionType: input.type ?? 'message',
        nextActionOwner: input.owner ?? 'me',
      },
      cx,
      [{ at: cx.stamp, text: `Следующий шаг: ${stepText(input)}` }],
    ),
    ctx,
  );
  await ctx.repos.leads.save([change]);
  await log(ctx, 'set_next', id, `Следующий шаг: ${stepText(input)}`);
  return { lead: toAiLead(toLeadDto(change.record)) };
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Название',
  phone: 'Телефон',
  city: 'Город',
  niche: 'Ниша',
  approach: 'Подход',
  tone: 'Тон',
  last: 'Последнее сообщение',
  decided: 'Решение',
  waits: 'Чего ждём',
  pains: 'Боли',
  offer: 'Предложение',
  amount: 'Сумма',
};
const CLIP = 60;
const clip = (v: string) => (v.length > CLIP ? `${v.slice(0, CLIP)}…` : v || 'пусто');

export async function updateFields(ctx: IAiContext, id: string, input: TAiEditInput) {
  need(ctx, 'edit');
  const current = await load(ctx, id);
  const { allowDuplicate, ...fields } = input;
  const diffs = Object.entries(fields)
    .filter(([k, v]) => v !== (current as unknown as Record<string, unknown>)[k])
    .map(([k, v]) => {
      const was = (current as unknown as Record<string, string>)[k] ?? '';
      return `${FIELD_LABELS[k] ?? k}: ${clip(was)} → ${clip(String(v))}`;
    });
  const cx = changeCtx(ctx);
  const change = patchLead(
    current,
    fields,
    cx,
    diffs.length ? [{ at: cx.stamp, text: `Изменено: ${diffs.join('; ')}${tag(ctx)}` }] : [],
  );
  await assertNoDuplicate(ctx.repos.leads, change.record, { allow: allowDuplicate, current });
  await ctx.repos.leads.save([change]);
  await log(ctx, 'edit', id, diffs.join('; ') || 'Без изменений');
  return { lead: toAiLead(toLeadDto(change.record)) };
}
