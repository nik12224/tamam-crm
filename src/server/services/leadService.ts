/**
 * Правила изменения лида для API v2: стадии, метка «жду ответа», записи истории.
 * Чистые функции без базы: легко тестировать и переиспользовать для токена Claude.
 */
import { emptyLead, LEAD_TEXT_FIELDS, type IHistoryEntry, type TLeadRecord } from '../domain/lead';
import { NEXT_TYPE_LABELS, ownerFromWaiting, waitingFromOwner } from '../domain/nextAction';
import {
  isLegacyStage,
  normalizeStage,
  stageLabel,
  waitingSinceAfterStageChange,
  type TStage,
} from '../domain/stages';
import { shortDate } from '../lib/time';
import type { ILeadChange } from '../repositories/types';
import type { TCompleteStepInput, TLeadCreateInput, TLeadPatchInput } from '../validation/lead';

export interface IChangeContext {
  now: number;
  /** Отметка времени для истории, «14.12 23:15». */
  stamp: string;
}

type TWritable = Omit<TLeadPatchInput, 'stage' | 'waitingSince' | 'nextActionOwner'>;

function assignFields(rec: TLeadRecord, input: TWritable): void {
  for (const f of LEAD_TEXT_FIELDS) {
    if (f === 'links') continue;
    const v = input[f];
    if (v !== undefined) rec[f] = v;
  }
  if (input.links !== undefined) rec.links = input.links.join('\n');
  if (input.textOnly !== undefined) rec.textOnly = input.textOnly;
  if (input.nextActionType !== undefined) rec.nextActionType = input.nextActionType;
  if (input.extra !== undefined) {
    const merged = { ...rec.extra };
    for (const [k, v] of Object.entries(input.extra)) {
      if (v === null) delete merged[k];
      else merged[k] = v;
    }
    rec.extra = merged;
  }
}

/** Явный выбор «Чей ход» ставит или снимает метку «жду ответа», а затем чей ход берётся из метки. */
function syncOwner(rec: TLeadRecord, owner: TLeadPatchInput['nextActionOwner'], now: number): void {
  if (owner !== undefined) rec.waitingSince = waitingFromOwner(owner, rec.waitingSince, now);
  rec.nextActionOwner = ownerFromWaiting(rec.waitingSince);
}

function moveStage(
  rec: TLeadRecord,
  next: TStage,
  ctx: IChangeContext,
  history: IHistoryEntry[],
): void {
  const prev = rec.stage;
  if (prev === next) return;
  const text =
    isLegacyStage(prev) && normalizeStage(prev) === next
      ? `Стадия переведена в новую воронку: ${stageLabel(prev)} → ${stageLabel(next)}`
      : `Стадия: ${stageLabel(prev)} → ${stageLabel(next)}`;
  history.push({ at: ctx.stamp, text });
  rec.waitingSince = waitingSinceAfterStageChange(prev, next, rec.waitingSince, ctx.now);
  rec.stage = next;
}

export function createLead(id: string, input: TLeadCreateInput, ctx: IChangeContext): ILeadChange {
  const rec = emptyLead(id, ctx.now);
  assignFields(rec, input);
  const stage = input.stage ?? 'new';
  rec.stage = stage;
  rec.waitingSince =
    input.waitingSince !== undefined ? input.waitingSince : stage === 'wrote' ? ctx.now : null;
  syncOwner(rec, input.nextActionOwner, ctx.now);
  return { record: rec, history: [{ at: ctx.stamp, text: 'Лид создан' }] };
}

/**
 * Применяет изменение. Старая стадия (sms4, warm, razbor) при любой записи через v2
 * переводится в новую воронку, а исходная стадия остаётся в истории.
 */
export function patchLead(
  current: TLeadRecord,
  patch: TLeadPatchInput,
  ctx: IChangeContext,
  extraHistory: IHistoryEntry[] = [],
): ILeadChange {
  const rec: TLeadRecord = { ...current, extra: { ...current.extra } };
  const history: IHistoryEntry[] = [];

  moveStage(rec, patch.stage ?? normalizeStage(rec.stage), ctx, history);

  const prevWaits = rec.waits;
  assignFields(rec, patch);
  if (
    patch.waits !== undefined &&
    patch.waits !== prevWaits &&
    /^Ответ/.test(patch.waits) &&
    !rec.waitingSince
  ) {
    rec.waitingSince = ctx.now;
  }
  if (patch.waitingSince !== undefined) rec.waitingSince = patch.waitingSince;
  syncOwner(rec, patch.nextActionOwner, ctx.now);

  rec.updated = ctx.now;
  return { record: rec, history: [...history, ...extraHistory] };
}

export const scheduleNote = (
  date: string,
  time: string | undefined,
  ctx: IChangeContext,
): IHistoryEntry => ({
  at: ctx.stamp,
  text: `Запланировано на ${shortDate(date)}${time ? ` ${time}` : ''}`,
});

const stepDue = (date: string, time: string): string =>
  date ? ` до ${shortDate(date)}${time ? ` ${time}` : ''}` : '';

/** «Созвон: обсудить демо до 16.12 10:00» */
const describeStep = (
  type: TLeadRecord['nextActionType'],
  text: string,
  date: string,
  time: string,
): string => `${NEXT_TYPE_LABELS[type]}${text ? `: ${text}` : ''}${stepDue(date, time)}`;

/**
 * «✓ Готово»: выполненный шаг и итог пишутся в историю, затем ставится новый шаг
 * или шаг очищается (ход снова мой), при необходимости лид уходит в паузу или отказ.
 */
export function completeStep(
  current: TLeadRecord,
  input: TCompleteStepInput,
  ctx: IChangeContext,
): ILeadChange {
  const done = describeStep(
    current.nextActionType,
    current.next,
    current.nextDate,
    current.nextTime,
  );
  const doneNote: IHistoryEntry = {
    at: ctx.stamp,
    text: `✓ Сделано: ${done}. Итог: ${input.result}`,
  };

  const patch: TLeadPatchInput = input.next
    ? {
        next: input.next.text,
        nextDate: input.next.date,
        nextTime: input.next.time ?? '',
        nextActionType: input.next.type,
        nextActionOwner: input.next.owner,
      }
    : { next: '', nextDate: '', nextTime: '', nextActionOwner: 'me' };
  if (input.stage) patch.stage = input.stage;

  const nextNotes: IHistoryEntry[] = [];
  if (input.next) {
    const n = input.next;
    const who = n.owner === 'client' ? 'ждём клиента' : 'мой ход';
    nextNotes.push({
      at: ctx.stamp,
      text: `Следующий шаг (${who}): ${describeStep(n.type, n.text, n.date, n.time ?? '')}`,
    });
  }
  // Порядок в истории: итог, смена стадии (если была), новый шаг.
  const change = patchLead(current, patch, ctx);
  return { record: change.record, history: [doneNote, ...change.history, ...nextNotes] };
}
