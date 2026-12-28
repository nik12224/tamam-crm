/**
 * Действия нейросети над лидами и разделом «Сайты и демо». Одни и те же для REST (/api/ai) и MCP (/mcp):
 * права, проверки, пометка «(ИИ: Имя)» в истории и журнал живут здесь, а не в роутах.
 * Удаления нет. Все записи идут через те же правила, что и из интерфейса.
 */
import { addAiLog, type IAiToken } from '../auth/aiStore';
import { getUserSettings } from '../auth/store';
import {
  CHANNEL_LABELS,
  experienceHint,
  NICHE_LABELS,
  SALES_LABELS,
  SKILL_LABELS,
} from '../domain/profileLabels';
import { MENTOR_LEVEL_LABELS, MENTOR_STYLE, MENTOR_UNKNOWN, mentorLevel } from '../domain/mentor';
import { AI, AI_PERMISSION_LABELS, type TAiPermission } from '../config/ai';
import { HTTP_STATUS } from '../config/http';
import { leadStageLabel, type TLeadRecord } from '../domain/lead';
import { splitLinks, toLeadDto } from '../domain/leadDto';
import { LIMITS } from '../config/limits';
import { SITE_KIND_LABELS, type ISiteRecord, type TSiteKind } from '../domain/site';
import { funnelStage, stageName, type TFunnel } from '../domain/funnel';
import { onStage, pickStage } from './funnel';
import { touchedLeadIds } from './touches';
import { HttpError, notFound } from '../lib/http';
import { historyStamp, shortDate } from '../lib/time';
import type { ILeadChange, IRepositories } from '../repositories/types';
import { assertNoDuplicate } from './duplicates';
import { createLead, patchLead, type IChangeContext } from './leadService';
import type { TAiCreateInput, TAiEditInput, TAiNextInput, TAiSiteInput } from '../validation/ai';

export interface IAiContext {
  db: D1Database;
  repos: IRepositories;
  tz: string;
  token: IAiToken;
}

export const tag = (ctx: IAiContext): string => ` (ИИ: ${ctx.token.name})`;
const stagesOf = async (ctx: IAiContext): Promise<TFunnel> => (await ctx.repos.funnel.get()).stages;
const changeCtx = async (ctx: IAiContext): Promise<IChangeContext> => ({
  now: Date.now(),
  stamp: historyStamp(ctx.tz),
  stages: await stagesOf(ctx),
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

export const log = (ctx: IAiContext, action: string, leadId: string, summary: string) =>
  addAiLog(ctx.db, { token: ctx.token, at: Date.now(), action, leadId, summary });

/** Лид для нейросети: только нужное, без служебных полей. */
export interface IAiLead {
  id: string;
  name: string;
  phone: string;
  city: string;
  niche: string;
  stage: string;
  stageLabel: string;
  /** Уже заплатил: это клиент с проектом, а не лид в воронке. */
  client: boolean;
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
  /** Найден поиском нейросети и ещё не проверен человеком. */
  aiFound: boolean;
  /** Дополнительные номера с подписями. */
  contacts: { phone: string; label: string }[];
  updated: number;
}

function toAiLead(r: TLeadRecord, stages: TFunnel): IAiLead {
  const l = toLeadDto(r, stages);
  return {
    id: l.id,
    name: l.name,
    phone: l.phone,
    city: l.city,
    niche: l.niche,
    stage: l.stage,
    stageLabel: leadStageLabel(r, stages),
    client: l.client,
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
    aiFound: Boolean(l.extra.aiFound),
    contacts: contactsOf(l.extra),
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
  q: { q?: string | undefined; stage?: string | undefined; limit?: number | undefined },
) {
  need(ctx, 'read');
  const [found, stages] = await Promise.all([
    ctx.repos.leads.list({ q: q.q || undefined }),
    stagesOf(ctx),
  ]);
  const all = q.stage ? onStage(found, q.stage, stages) : found;
  const items = all.slice(0, q.limit ?? AI.LIST_DEFAULT).map((r) => toAiLead(r, stages));
  return { items, total: all.length };
}

export async function getLead(ctx: IAiContext, id: string) {
  need(ctx, 'read');
  const lead = await load(ctx, id);
  const history = await ctx.repos.history.listByLead(id);
  return { lead: toAiLead(lead, await stagesOf(ctx)), history: history.slice(-AI.HISTORY_TAIL) };
}

export async function createLeadAi(ctx: IAiContext, input: TAiCreateInput) {
  need(ctx, 'create');
  const cx = await changeCtx(ctx);
  const { source: rawSource, ...fields } = input;
  // переводы строк в источнике ни к чему: в истории и плашке он одной строкой
  const source = rawSource?.replace(/\s+/g, ' ').trim();
  const change = marked(createLead(crypto.randomUUID(), fields, cx), ctx);
  if (source) {
    // лид найден поиском: пока человек не подтвердит, он помечен и ждёт проверки
    change.record.extra = {
      ...change.record.extra,
      aiFound: { source, at: cx.now, by: ctx.token.name },
    };
    change.history.push({
      at: cx.stamp,
      text: `Найден нейросетью, проверьте. Источник: ${source}${tag(ctx)}`,
    });
  }
  await assertNoDuplicate(ctx.repos.leads, change.record, { allow: input.allowDuplicate });
  await ctx.repos.leads.create(change);
  await log(ctx, 'create', change.record.id, `Создан лид «${change.record.name}»`);
  return { lead: toAiLead(change.record, cx.stages) };
}

export async function addNote(ctx: IAiContext, id: string, text: string) {
  need(ctx, 'note');
  const current = await load(ctx, id);
  const cx = await changeCtx(ctx);
  const change = patchLead(current, {}, cx, [{ at: cx.stamp, text: `${text}${tag(ctx)}` }]);
  await ctx.repos.leads.save([change]);
  await log(ctx, 'note', id, `Заметка: ${text}`);
  return { ok: true };
}

export async function changeStage(ctx: IAiContext, id: string, stage: string) {
  need(ctx, 'stage');
  const current = await load(ctx, id);
  const cx = await changeCtx(ctx);
  const change = marked(patchLead(current, { stage }, cx), ctx);
  await ctx.repos.leads.save([change]);
  // перевод в «Связались» нейросетью тоже касание, как из интерфейса
  await ctx.repos.touches.add(touchedLeadIds([{ before: current, after: change.record }]), cx.now);
  const [from, to] = [funnelStage(current, cx.stages), pickStage(stage, cx.stages)];
  await log(
    ctx,
    'stage',
    id,
    `Стадия: ${stageName(from, cx.stages)} → ${stageName(to, cx.stages)}`,
  );
  return { lead: toAiLead(change.record, cx.stages) };
}

const stepText = (n: TAiNextInput): string =>
  `${n.text}${n.date ? ` до ${shortDate(n.date)}${n.time ? ` ${n.time}` : ''}` : ''}`;

/** Предложение шага: только запись в истории, сам шаг не меняется. Решает человек. */
export async function suggestNext(ctx: IAiContext, id: string, input: TAiNextInput) {
  need(ctx, 'note');
  const current = await load(ctx, id);
  const cx = await changeCtx(ctx);
  const note = `Предлагает следующий шаг: ${stepText(input)}${tag(ctx)}`;
  await ctx.repos.leads.save([patchLead(current, {}, cx, [{ at: cx.stamp, text: note }])]);
  await log(ctx, 'suggest_next', id, note);
  return { ok: true, applied: false, message: 'Предложение записано в историю лида.' };
}

/** Ставит шаг сам. Нужно отдельное разрешение. */
export async function setNext(ctx: IAiContext, id: string, input: TAiNextInput) {
  need(ctx, 'next');
  const current = await load(ctx, id);
  const cx = await changeCtx(ctx);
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
  return { lead: toAiLead(change.record, cx.stages) };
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

const digitsOf = (v: string): string => v.replace(/\D/g, '');

/** Дополнительные номера из extra.contacts без мусора. */
export function contactsOf(extra: Record<string, unknown>): { phone: string; label: string }[] {
  const raw = extra.contacts;
  if (!Array.isArray(raw)) return [];
  const out: { phone: string; label: string }[] = [];
  for (const c of raw) {
    const phone = digitsOf(String((c as { phone?: unknown })?.phone ?? ''));
    const label = (c as { label?: unknown })?.label;
    if (phone && typeof label === 'string' && !out.some((x) => x.phone === phone)) {
      out.push({ phone, label });
    }
  }
  return out;
}

/** Ссылки: добавляем новые, убираем указанные, повторы без учёта регистра не плодим. */
function mergeLinks(current: string[], add: string[] = [], remove: string[] = []): string[] {
  const gone = new Set(remove.map((x) => x.toLowerCase()));
  const kept = current.filter((x) => !gone.has(x.toLowerCase()));
  const seen = new Set(kept.map((x) => x.toLowerCase()));
  const added = add.filter((x) => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
  return [...kept, ...added].slice(0, LIMITS.LINKS_COUNT);
}

function mergeContacts(
  current: { phone: string; label: string }[],
  add: { phone: string; label: string }[] = [],
  remove: string[] = [],
): { phone: string; label: string }[] {
  const gone = new Set(remove.map(digitsOf));
  let list = current.filter((c) => !gone.has(c.phone));
  for (const c of add) {
    const phone = digitsOf(c.phone);
    list = list.some((x) => x.phone === phone)
      ? list.map((x) => (x.phone === phone ? { phone, label: c.label || x.label } : x))
      : [...list, { phone, label: c.label }];
  }
  return list.slice(0, AI.CONTACTS_MAX * 2);
}

export async function updateFields(ctx: IAiContext, id: string, input: TAiEditInput) {
  need(ctx, 'edit');
  const current = await load(ctx, id);
  const { allowDuplicate, addLinks, removeLinks, addContacts, removeContacts, ...fields } = input;
  const diffs = Object.entries(fields)
    .filter(([k, v]) => v !== (current as unknown as Record<string, unknown>)[k])
    .map(([k, v]) => {
      const was = (current as unknown as Record<string, string>)[k] ?? '';
      return `${FIELD_LABELS[k] ?? k}: ${clip(was)} → ${clip(String(v))}`;
    });
  const patch: Record<string, unknown> = { ...fields };

  if (addLinks?.length || removeLinks?.length) {
    const before = splitLinks(current.links);
    const after = mergeLinks(before, addLinks, removeLinks);
    if (after.join('\n') !== before.join('\n')) {
      patch.links = after;
      const plus = after.filter((x) => !before.includes(x));
      const minus = before.filter((x) => !after.includes(x));
      diffs.push(
        `Ссылки: ${[...plus.map((x) => `+ ${clip(x)}`), ...minus.map((x) => `− ${clip(x)}`)].join(', ')}`,
      );
    }
  }
  if (addContacts?.length || removeContacts?.length) {
    const before = contactsOf(current.extra);
    const after = mergeContacts(before, addContacts, removeContacts);
    if (JSON.stringify(after) !== JSON.stringify(before)) {
      patch.extra = { contacts: after };
      const plus = after.filter(
        (c) => !before.some((b) => b.phone === c.phone && b.label === c.label),
      );
      const minus = before.filter((b) => !after.some((c) => c.phone === b.phone));
      diffs.push(
        `Доп. номера: ${[
          ...plus.map((c) => `+ ${c.phone}${c.label ? ` (${c.label})` : ''}`),
          ...minus.map((c) => `− ${c.phone}`),
        ].join(', ')}`,
      );
    }
  }
  const cx = await changeCtx(ctx);
  const change = patchLead(
    current,
    patch,
    cx,
    diffs.length ? [{ at: cx.stamp, text: `Изменено: ${diffs.join('; ')}${tag(ctx)}` }] : [],
  );
  await assertNoDuplicate(ctx.repos.leads, change.record, { allow: allowDuplicate, current });
  await ctx.repos.leads.save([change]);
  await log(ctx, 'edit', id, diffs.join('; ') || 'Без изменений');
  return { lead: toAiLead(change.record, cx.stages) };
}

/** Сайт для нейросети: то же, что человек видит в «Сайты и демо». */
export interface IAiSite {
  id: string;
  title: string;
  kind: TSiteKind;
  kindLabel: string;
  url: string;
  city: string;
  niche: string;
  note: string;
  /** Лид, для которого сделан сайт, или null. */
  leadId: string | null;
  created: number;
}

export function toAiSite(s: ISiteRecord): IAiSite {
  return {
    id: s.id,
    title: s.title,
    kind: s.kind,
    kindLabel: SITE_KIND_LABELS[s.kind],
    url: s.url,
    city: s.city,
    niche: s.niche,
    note: s.note,
    leadId: s.leadId,
    created: s.created,
  };
}

/** Адрес для сравнения: без регистра, без протокола и без косой черты в конце. */
const urlKey = (v: string): string =>
  v
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');

export async function listSites(
  ctx: IAiContext,
  q: { q?: string | undefined; leadId?: string | undefined },
) {
  need(ctx, 'read');
  const needle = q.q?.toLowerCase();
  const items = (await ctx.repos.sites.list())
    .filter((s) => !q.leadId || s.leadId === q.leadId)
    .filter(
      (s) =>
        !needle ||
        [s.title, s.url, s.city, s.niche].some((field) => field.toLowerCase().includes(needle)),
    )
    .map(toAiSite);
  return { items, total: items.length };
}

/** Добавляет сайт, демо или разбор. Повтор по адресу не создаёт: возвращает ошибку с найденным. */
export async function addSite(ctx: IAiContext, input: TAiSiteInput) {
  need(ctx, 'create');
  if (input.leadId && !(await ctx.repos.leads.exists(input.leadId))) throw notFound();
  const url = input.url ?? '';
  if (url) {
    const found = (await ctx.repos.sites.list()).find((s) => urlKey(s.url) === urlKey(url));
    if (found) {
      throw new HttpError(HTTP_STATUS.CONFLICT, 'duplicate', {
        site: toAiSite(found),
        message: `Такой адрес уже есть в «Сайты и демо»: «${found.title}» (id ${found.id}). Второй раз не добавляю.`,
      });
    }
  }
  const now = Date.now();
  const site: ISiteRecord = {
    id: crypto.randomUUID(),
    leadId: input.leadId ?? null,
    title: input.title,
    kind: input.kind ?? 'demo',
    url,
    city: input.city ?? '',
    niche: input.niche ?? '',
    note: input.note ?? '',
    created: now,
    updated: now,
  };
  await ctx.repos.sites.upsert(site);
  await log(
    ctx,
    'site',
    site.leadId ?? '',
    `Добавлен сайт «${site.title}» (${SITE_KIND_LABELS[site.kind]})`,
  );
  return { site: toAiSite(site) };
}

/** Профиль человека из мастера настройки: по нему нейросеть подбирает уровень советов. */
/** Уровень и стиль наставника для этого человека. */
function mentorOf(skill: number | null, sales: number | null) {
  const level = mentorLevel(skill, sales);
  return level
    ? { level: MENTOR_LEVEL_LABELS[level], style: MENTOR_STYLE[level] }
    : { level: null, style: MENTOR_UNKNOWN };
}

export async function getProfile(ctx: IAiContext) {
  need(ctx, 'read');
  const [s, stages] = await Promise.all([
    getUserSettings(ctx.db, ctx.token.ownerId),
    stagesOf(ctx),
  ]);
  const p = s.profile;
  const known = p.onboarding === 'done';
  return {
    company: s.brandName,
    configured: known,
    niche: p.niche ? NICHE_LABELS[p.niche] : null,
    about: p.about || null,
    skill: p.skill === null ? null : SKILL_LABELS[p.skill],
    sales: p.sales === null ? null : SALES_LABELS[p.sales],
    channels: p.channels.map((c) => CHANNEL_LABELS[c]),
    touchesPerDay: s.touchGoal,
    stages: stages.map(({ key, name }) => ({ key, name })),
    focus: experienceHint(p.skill, p.sales),
    mentor: mentorOf(p.skill, p.sales),
    note: known
      ? undefined
      : 'Человек ещё не прошёл настройку CRM. Не гадайте про его уровень: спросите, чем он занимается и есть ли опыт продаж.',
  };
}
