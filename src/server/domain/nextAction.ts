/** Чей ход в «Следующем шаге»: мой или ждём клиента. */
export const NEXT_OWNERS = ['me', 'client'] as const;
export type NextOwner = (typeof NEXT_OWNERS)[number];

/** Тип действия «Следующего шага». Порядок = порядок чипов в интерфейсе. */
export const NEXT_TYPES = ['message', 'demo', 'call', 'followup', 'meeting'] as const;
export type NextType = (typeof NEXT_TYPES)[number];

export const NEXT_TYPE_LABELS: Record<NextType, string> = {
  message: 'Написать',
  demo: 'Отправить демо',
  call: 'Созвон',
  followup: 'Дожим',
  meeting: 'Встреча',
};

export const DEFAULT_NEXT_TYPE: NextType = 'message';

export const isNextOwner = (v: unknown): v is NextOwner => NEXT_OWNERS.includes(v as NextOwner);
export const isNextType = (v: unknown): v is NextType => NEXT_TYPES.includes(v as NextType);

/**
 * «Чей ход» и метка «жду ответа» (waitingSince) всегда совпадают: ждём клиента, пока метка стоит.
 * Метка главная, потому что её ставит и снимает ещё и старый интерфейс.
 */
export const ownerFromWaiting = (waitingSince: number | null): NextOwner => (waitingSince ? 'client' : 'me');

/** Метка «жду ответа» после явного выбора «Чей ход». Уже стоящую метку не сдвигаем. */
export const waitingFromOwner = (owner: NextOwner, current: number | null, now: number): number | null =>
  owner === 'client' ? (current ?? now) : null;
