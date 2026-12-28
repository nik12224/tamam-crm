/**
 * Формат старого интерфейса public/old.html: { id, data } с документом в camelCase.
 * Логика перенесена из прежнего src/worker.js без изменений, чтобы старая CRM работала как раньше.
 */
import { LEAD_TEXT_FIELDS, type IHistoryEntry, type IHistoryItem, type TLeadRecord } from './lead';
import { SITE_KINDS, type TSiteKind, type ISiteRecord } from './site';
import { DEFAULT_NEXT_TYPE, isNextType, ownerFromWaiting } from './nextAction';
import { isOwnStage, OWN_BASE } from './funnel';
import { isDbStage } from './stages';
import { LIMITS } from '../config/limits';

type TDoc = Record<string, unknown>;

const KNOWN = new Set<string>([
  ...LEAD_TEXT_FIELDS,
  'stage',
  'ownStage',
  'textOnly',
  'waitingSince',
  'nextActionOwner',
  'nextActionType',
  'history',
  'updated',
  'created',
  'id',
]);
const str = (v: unknown, max: number = LIMITS.LEGACY_FIELD): string =>
  (v == null ? '' : String(v)).slice(0, max);

/**
 * Старый интерфейс не знает про тип «Следующего шага»: если его нет в документе,
 * берём значение из базы (current), чтобы старый PUT его не затёр.
 * Чей ход всегда следует за меткой «жду ответа», которую старый интерфейс ведёт сам.
 */
export function legacyDocToLead(
  id: string,
  d: TDoc,
  now: number,
  current: TLeadRecord | null = null,
): { record: TLeadRecord; history: IHistoryEntry[] } {
  const extra: Record<string, unknown> = {};
  for (const k of Object.keys(d)) if (!KNOWN.has(k)) extra[k] = d[k];
  const ws = Number(d.waitingSince);
  const text = Object.fromEntries(LEAD_TEXT_FIELDS.map((f) => [f, str(d[f])])) as Record<
    (typeof LEAD_TEXT_FIELDS)[number],
    string
  >;
  const waitingSince = d.waitingSince && Number.isFinite(ws) && ws > 0 ? Math.round(ws) : null;
  const record: TLeadRecord = {
    ...text,
    id,
    stage: isDbStage(d.stage) ? d.stage : 'new',
    // старый интерфейс своих стадий не знает: перенёс лида в другую колонку, своя стадия снимается
    ownStage: d.stage === OWN_BASE && isOwnStage(d.ownStage) ? d.ownStage : null,
    textOnly: Boolean(d.textOnly),
    waitingSince,
    nextActionOwner: ownerFromWaiting(waitingSince),
    nextActionType: isNextType(d.nextActionType)
      ? d.nextActionType
      : (current?.nextActionType ?? DEFAULT_NEXT_TYPE),
    projectPaid: current?.projectPaid ?? false,
    extra,
    created: Number(d.created) || Number(d.updated) || now,
    updated: Number(d.updated) || now,
  };
  const history = Array.isArray(d.history)
    ? d.history
        .filter((h): h is TDoc => Boolean(h) && typeof h === 'object')
        .map((h) => ({ at: str(h.d).slice(0, LIMITS.HISTORY_AT), text: str(h.t) }))
    : [];
  return { record, history };
}

export function leadToLegacyDoc(r: TLeadRecord, history: IHistoryItem[]): TDoc {
  const d: TDoc = {
    stage: r.stage,
    ...(r.ownStage ? { ownStage: r.ownStage } : {}),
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

export function legacyDocToSite(
  id: string,
  d: TDoc,
  leadId: string | null,
  now: number,
): ISiteRecord {
  return {
    id,
    leadId,
    kind: SITE_KINDS.includes(d.k as TSiteKind) ? (d.k as TSiteKind) : 'demo',
    title: str(d.t, LIMITS.MEDIUM),
    url: str(d.url, LIMITS.MEDIUM),
    city: str(d.city, LIMITS.MEDIUM),
    niche: str(d.niche, LIMITS.MEDIUM),
    note: str(d.note, LIMITS.MEDIUM),
    created: Number(d.created) || now,
    updated: Number(d.updated) || now,
  };
}

export const siteToLegacyDoc = (s: ISiteRecord): TDoc => ({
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
