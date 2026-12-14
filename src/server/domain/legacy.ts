/**
 * Формат старого интерфейса public/index.html: { id, data } с документом в camelCase.
 * Логика перенесена из прежнего src/worker.js без изменений, чтобы старая CRM работала как раньше.
 */
import { LEAD_TEXT_FIELDS, type HistoryEntry, type HistoryItem, type LeadRecord } from './lead';
import { SITE_KINDS, type SiteKind, type SiteRecord } from './site';
import { DEFAULT_NEXT_TYPE, isNextType, ownerFromWaiting } from './nextAction';
import { isDbStage } from './stages';

type Doc = Record<string, unknown>;

const KNOWN = new Set<string>([
  ...LEAD_TEXT_FIELDS,
  'stage',
  'textOnly',
  'waitingSince',
  'nextActionOwner',
  'nextActionType',
  'history',
  'updated',
  'created',
  'id',
]);
const str = (v: unknown, max = 20000): string => (v == null ? '' : String(v)).slice(0, max);

/**
 * Старый интерфейс не знает про тип «Следующего шага»: если его нет в документе,
 * берём значение из базы (current), чтобы старый PUT его не затёр.
 * Чей ход всегда следует за меткой «жду ответа», которую старый интерфейс ведёт сам.
 */
export function legacyDocToLead(
  id: string,
  d: Doc,
  now: number,
  current: LeadRecord | null = null,
): { record: LeadRecord; history: HistoryEntry[] } {
  const extra: Record<string, unknown> = {};
  for (const k of Object.keys(d)) if (!KNOWN.has(k)) extra[k] = d[k];
  const ws = Number(d.waitingSince);
  const text = Object.fromEntries(LEAD_TEXT_FIELDS.map((f) => [f, str(d[f])])) as Record<(typeof LEAD_TEXT_FIELDS)[number], string>;
  const waitingSince = d.waitingSince && Number.isFinite(ws) && ws > 0 ? Math.round(ws) : null;
  const record: LeadRecord = {
    ...text,
    id,
    stage: isDbStage(d.stage) ? d.stage : 'new',
    textOnly: Boolean(d.textOnly),
    waitingSince,
    nextActionOwner: ownerFromWaiting(waitingSince),
    nextActionType: isNextType(d.nextActionType) ? d.nextActionType : (current?.nextActionType ?? DEFAULT_NEXT_TYPE),
    extra,
    created: Number(d.created) || Number(d.updated) || now,
    updated: Number(d.updated) || now,
  };
  const history = Array.isArray(d.history)
    ? d.history
        .filter((h): h is Doc => Boolean(h) && typeof h === 'object')
        .map((h) => ({ at: str(h.d).slice(0, 40), text: str(h.t) }))
    : [];
  return { record, history };
}

export function leadToLegacyDoc(r: LeadRecord, history: HistoryItem[]): Doc {
  const d: Doc = {
    stage: r.stage,
    textOnly: r.textOnly,
    waitingSince: r.waitingSince ? String(r.waitingSince) : '',
    nextActionOwner: r.nextActionOwner,
    nextActionType: r.nextActionType,
    history: history.map((h) => ({ d: h.at, t: h.text })),
    updated: r.updated,
    created: r.created,
  };
  for (const f of LEAD_TEXT_FIELDS) d[f] = r[f];
  return Object.assign(d, r.extra);
}

export function legacyDocToSite(id: string, d: Doc, leadId: string | null, now: number): SiteRecord {
  return {
    id,
    leadId,
    kind: SITE_KINDS.includes(d.k as SiteKind) ? (d.k as SiteKind) : 'demo',
    title: str(d.t, 2000),
    url: str(d.url, 2000),
    city: str(d.city, 2000),
    niche: str(d.niche, 2000),
    note: str(d.note, 2000),
    created: Number(d.created) || now,
    updated: Number(d.updated) || now,
  };
}

export const siteToLegacyDoc = (s: SiteRecord): Doc => ({
  t: s.title,
  k: s.kind,
  url: s.url,
  city: s.city,
  niche: s.niche,
  note: s.note,
  leadId: s.leadId ?? '',
  created: s.created,
  updated: s.updated,
});
