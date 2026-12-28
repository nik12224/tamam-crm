import {
  LEAD_TEXT_COLUMNS,
  LEAD_TEXT_FIELDS,
  type IHistoryEntry,
  type TLeadRecord,
} from '../../domain/lead';
import { DEFAULT_NEXT_TYPE, isNextType, ownerFromWaiting } from '../../domain/nextAction';
import { isOwnStage } from '../../domain/funnel';
import { isDbStage } from '../../domain/stages';

export type TLeadRow = Record<string, string | number | null>;

export function rowToLead(r: TLeadRow, projectPaid = false): TLeadRecord {
  let extra: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(String(r.extra ?? '{}'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      extra = parsed as Record<string, unknown>;
  } catch {
    extra = {};
  }
  const text = Object.fromEntries(
    LEAD_TEXT_FIELDS.map((f) => [f, String(r[LEAD_TEXT_COLUMNS[f]] ?? '')]),
  ) as Record<(typeof LEAD_TEXT_FIELDS)[number], string>;
  const waitingSince = r.waiting_since ? Number(r.waiting_since) : null;
  return {
    ...text,
    id: String(r.id),
    stage: isDbStage(r.stage) ? r.stage : 'new',
    ownStage: isOwnStage(r.own_stage) ? r.own_stage : null,
    textOnly: Boolean(r.text_only),
    waitingSince,
    // Метку «жду ответа» мог поменять старый интерфейс, поэтому чей ход читаем из неё.
    nextActionOwner: ownerFromWaiting(waitingSince),
    nextActionType: isNextType(r.next_action_type) ? r.next_action_type : DEFAULT_NEXT_TYPE,
    projectPaid,
    extra,
    created: Number(r.created),
    updated: Number(r.updated),
  };
}

export function leadToRow(l: TLeadRecord): TLeadRow {
  const row: TLeadRow = {
    id: l.id,
    stage: l.stage,
    own_stage: l.ownStage,
    text_only: l.textOnly ? 1 : 0,
    waiting_since: l.waitingSince,
    next_action_owner: l.nextActionOwner,
    next_action_type: l.nextActionType,
    extra: JSON.stringify(l.extra),
    created: l.created,
    updated: l.updated,
  };
  for (const f of LEAD_TEXT_FIELDS) row[LEAD_TEXT_COLUMNS[f]] = l[f];
  return row;
}

/**
 * Колонки известны заранее (не из ввода), поэтому их можно подставлять в SQL.
 * Лид всегда пишется с владельцем. Если запись с таким id уже есть у другого человека,
 * обновление её не затрагивает (условие WHERE в конце), чужой лид перезаписать нельзя.
 */
export function upsertLeadStmt(
  db: D1Database,
  l: TLeadRecord,
  ownerId: string,
): D1PreparedStatement {
  const row: TLeadRow = { ...leadToRow(l), owner_id: ownerId };
  const cols = Object.keys(row);
  const set = cols
    .filter((c) => c !== 'id' && c !== 'created' && c !== 'owner_id')
    .map((c) => `${c}=excluded.${c}`)
    .join(',');
  return db
    .prepare(
      `INSERT INTO leads (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})
       ON CONFLICT(id) DO UPDATE SET ${set} WHERE leads.owner_id = excluded.owner_id`,
    )
    .bind(...cols.map((c) => row[c]));
}

/** Дописывает запись в конец истории лида (pos = max + 1), только если лид принадлежит этому человеку. */
export function appendHistoryStmt(
  db: D1Database,
  leadId: string,
  h: IHistoryEntry,
  ownerId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO lead_history (lead_id, pos, at, text)
       SELECT l.id, COALESCE((SELECT MAX(pos) FROM lead_history WHERE lead_id = l.id), -1) + 1, ?, ?
       FROM leads l WHERE l.id = ? AND l.owner_id = ?`,
    )
    .bind(h.at, h.text, leadId, ownerId);
}
