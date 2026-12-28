import type { TLeadRecord } from '../domain/lead';
import { normalizeStage } from '../domain/stages';
import type { TNextType } from '../domain/nextAction';
import type { ILeadChange, IRepositories } from '../repositories/types';
import type { TCompleteStepInput } from '../validation/lead';
import { completeStep, type IChangeContext } from './leadService';

/** Какие шаги при выполнении считаются касанием: написал, позвонил, дожал. Демо и встреча нет. */
export const TOUCH_STEP_TYPES: readonly TNextType[] = ['message', 'call', 'followup'];

/** Выполнен шаг через «Готово»: касание, если тип шага из списка. */
export const isTouchStep = (type: TNextType): boolean => TOUCH_STEP_TYPES.includes(type);

/** Лид только что переведён в «Написал» из другой стадии: это тоже касание. */
export const movedToWrote = (before: TLeadRecord, after: TLeadRecord): boolean =>
  normalizeStage(before.stage) !== 'wrote' && normalizeStage(after.stage) === 'wrote';

/**
 * Какие лиды получили касание в этом изменении. Один лид даёт не больше одного касания за раз,
 * даже если «Готово» и перевод в «Написал» случились одновременно.
 */
export function touchedLeadIds(
  changes: readonly { before: TLeadRecord; after: TLeadRecord; doneStepType?: TNextType }[],
): string[] {
  const ids = new Set<string>();
  for (const c of changes) {
    const stepDone = c.doneStepType !== undefined && isTouchStep(c.doneStepType);
    if (stepDone || movedToWrote(c.before, c.after)) ids.add(c.after.id);
  }
  return [...ids];
}

/** «Готово» целиком: итог и новый шаг в базу, касание в счётчик. Одинаково из CRM и из бота. */
export async function finishStep(
  repos: Pick<IRepositories, 'leads' | 'touches'>,
  current: TLeadRecord,
  input: TCompleteStepInput,
  ctx: IChangeContext,
): Promise<ILeadChange> {
  const change = completeStep(current, input, ctx);
  await repos.leads.save([change]);
  await repos.touches.add(
    touchedLeadIds([
      { before: current, after: change.record, doneStepType: current.nextActionType },
    ]),
    ctx.now,
  );
  return change;
}
