import type { TNextType } from '../../../shared/api/types';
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
