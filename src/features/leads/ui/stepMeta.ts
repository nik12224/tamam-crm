import type { TNextOwner, TNextType } from '../../../shared/api/types';
import type { TIconName } from '../../../shared/ui/Icon';

export const NEXT_TYPES: readonly TNextType[] = ['message', 'demo', 'call', 'followup', 'meeting'];

export const NEXT_TYPE_LABELS: Record<TNextType, string> = {
  message: 'Написать',
  demo: 'Отправить демо',
  call: 'Созвон',
  followup: 'Дожим',
  meeting: 'Встреча',
};

export const NEXT_TYPE_ICONS: Record<TNextType, TIconName> = {
  message: 'message',
  demo: 'demo',
  call: 'phone',
  followup: 'refresh',
  meeting: 'meeting',
};

/** Подписи режима «Жду ответа»: тип действия там не выбирается, он всегда «дожим» (напомнить). */
export const WAITING_LABEL = 'Жду ответа';
export const WAITING_ICON: TIconName = 'clock';
/** Быстрые причины ожидания: подставляются в текст шага. */
export const WAITING_REASONS = ['ответ на демо', 'ответ на цену', 'ответ на сообщение', 'решение'];

interface IStepKind {
  nextActionOwner: TNextOwner;
  nextActionType: TNextType;
}

/** Что показать вместо типа: «Жду ответа» когда ход клиента, иначе «Написать», «Созвон» и т.д. */
export const stepLabel = (l: IStepKind): string =>
  l.nextActionOwner === 'client' ? WAITING_LABEL : NEXT_TYPE_LABELS[l.nextActionType];

export const stepIcon = (l: IStepKind): TIconName =>
  l.nextActionOwner === 'client' ? WAITING_ICON : NEXT_TYPE_ICONS[l.nextActionType];
