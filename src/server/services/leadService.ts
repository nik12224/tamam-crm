/**
 * Правила изменения лида для API v2: стадии, метка «жду ответа», записи истории.
 * Чистые функции без базы: легко тестировать и переиспользовать для токена Claude.
 */
import { emptyLead, LEAD_TEXT_FIELDS, type HistoryEntry, type LeadRecord } from '../domain/lead';
import { isLegacyStage, normalizeStage, stageLabel, waitingSinceAfterStageChange, type Stage } from '../domain/stages';
import { shortDate } from '../lib/time';
import type { LeadChange } from '../repositories/types';
import type { LeadCreateInput, LeadPatchInput } from '../validation/lead';

export interface ChangeContext {
  now: number;
  /** Отметка времени для истории, «14.12 23:15». */
  stamp: string;
}

type Writable = Omit<LeadPatchInput, 'stage' | 'waitingSince'>;

function assignFields(rec: LeadRecord, input: Writable): void {
  for (const f of LEAD_TEXT_FIELDS) {
    if (f === 'links') continue;
    const v = input[f];
    if (v !== undefined) rec[f] = v;
  }
  if (input.links !== undefined) rec.links = input.links.join('\n');
  if (input.textOnly !== undefined) rec.textOnly = input.textOnly;
}

function moveStage(rec: LeadRecord, next: Stage, ctx: ChangeContext, history: HistoryEntry[]): void {
  const prev = rec.stage;
  if (prev === next) return;
  const text = isLegacyStage(prev) && normalizeStage(prev) === next
    ? `Стадия переведена в новую воронку: ${stageLabel(prev)} → ${stageLabel(next)}`
    : `Стадия: ${stageLabel(prev)} → ${stageLabel(next)}`;
  history.push({ at: ctx.stamp, text });
  rec.waitingSince = waitingSinceAfterStageChange(prev, next, rec.waitingSince, ctx.now);
  rec.stage = next;
}

export function createLead(id: string, input: LeadCreateInput, ctx: ChangeContext): LeadChange {
  const rec = emptyLead(id, ctx.now);
  assignFields(rec, input);
  const stage = input.stage ?? 'new';
  rec.stage = stage;
  rec.waitingSince = input.waitingSince !== undefined ? input.waitingSince : stage === 'wrote' ? ctx.now : null;
  return { record: rec, history: [{ at: ctx.stamp, text: 'Лид создан' }] };
}

/**
 * Применяет изменение. Старая стадия (sms4, warm, razbor) при любой записи через v2
 * переводится в новую воронку, а исходная стадия остаётся в истории.
 */
export function patchLead(current: LeadRecord, patch: LeadPatchInput, ctx: ChangeContext, extraHistory: HistoryEntry[] = []): LeadChange {
  const rec: LeadRecord = { ...current, extra: { ...current.extra } };
  const history: HistoryEntry[] = [];

  moveStage(rec, patch.stage ?? normalizeStage(rec.stage), ctx, history);

  const prevWaits = rec.waits;
  assignFields(rec, patch);
  if (patch.waits !== undefined && patch.waits !== prevWaits && /^Ответ/.test(patch.waits) && !rec.waitingSince) {
    rec.waitingSince = ctx.now;
  }
  if (patch.waitingSince !== undefined) rec.waitingSince = patch.waitingSince;

  rec.updated = ctx.now;
  return { record: rec, history: [...history, ...extraHistory] };
}

export const scheduleNote = (date: string, time: string | undefined, ctx: ChangeContext): HistoryEntry => ({
  at: ctx.stamp,
  text: `Запланировано на ${shortDate(date)}${time ? ` ${time}` : ''}`,
});
