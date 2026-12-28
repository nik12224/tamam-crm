import { CLIENT_LABEL, STAGES, STAGE_LABELS } from '../../server/domain/stages';
import type { TStage } from '../api/types';

export { CLIENT_LABEL, STAGES, STAGE_LABELS };

/** Цвет точки стадии в воронке и списках (как в макете). */
export const STAGE_COLORS: Record<TStage, string> = {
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
export const ACTIVE_STAGES: readonly TStage[] = STAGES.filter((s) => s !== 'pause' && s !== 'lost');

/** Короткие подписи для бейджей и узких колонок. */
export const STAGE_SHORT: Record<TStage, string> = {
  new: 'Новый',
  wrote: 'Связались',
  replied: 'В диалоге',
  diag: 'Диагностика',
  offer: 'Предложение',
  paid: 'Ждём оплату',
  pause: 'Пауза',
  lost: 'Отказ',
};

/** Цвет клиента: он уже не в воронке, поэтому фирменный, а не цвет стадии. */
const CLIENT_COLOR = 'var(--teal)';

interface IStaged {
  stage: TStage;
  client: boolean;
}

/** Что написать и каким цветом отметить: стадия лида или «Клиент», если он уже заплатил. */
export const stageMeta = (l: IStaged): { label: string; color: string } =>
  l.client
    ? { label: CLIENT_LABEL, color: CLIENT_COLOR }
    : { label: STAGE_SHORT[l.stage], color: STAGE_COLORS[l.stage] };
