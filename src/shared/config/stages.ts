import { STAGES, STAGE_LABELS } from '../../server/domain/stages';
import type { Stage } from '../api/types';

export { STAGES, STAGE_LABELS };

/** Цвет точки стадии в воронке и списках (как в макете). */
export const STAGE_COLORS: Record<Stage, string> = {
  new: '#94A3B8',
  wrote: '#60A5FA',
  replied: '#14B8C4',
  diag: '#A78BFA',
  offer: '#F59E0B',
  paid: '#22C55E',
  pause: '#CBD5E1',
  lost: '#F87171',
};

/** Активные стадии воронки (без итоговых Пауза и Отказ). */
export const ACTIVE_STAGES: readonly Stage[] = STAGES.filter((s) => s !== 'pause' && s !== 'lost');
