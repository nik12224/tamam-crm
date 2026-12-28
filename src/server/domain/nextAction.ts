/** Чей ход в «Следующем шаге»: мой или ждём клиента. */
export const NEXT_OWNERS = ['me', 'client'] as const;
export type TNextOwner = (typeof NEXT_OWNERS)[number];

/** Тип действия «Следующего шага». Порядок = порядок чипов в интерфейсе. */
export const NEXT_TYPES = ['message', 'demo', 'call', 'followup', 'meeting'] as const;
export type TNextType = (typeof NEXT_TYPES)[number];

export const NEXT_TYPE_LABELS: Record<TNextType, string> = {
  message: 'Написать',
  demo: 'Отправить демо',
  call: 'Созвон',
  followup: 'Дожим',
  meeting: 'Встреча',
};

/** Быстрые итоги шага в форме «Готово» и в боте. */
export const QUICK_RESULTS = ['Не дозвонился', 'Попросил КП', 'Думает'];
/** Закрываем ожидание ответа: «не дозвонился» тут не к месту, нужен «не ответил». */
export const WAITING_RESULTS = ['Не ответил', 'Попросил КП', 'Думает'];
/** Обычный итог для этого типа шага: стоит первым. */
export const USUAL_RESULT: Record<TNextType, string> = {
  message: 'Написал',
  demo: 'Отправил демо',
  call: 'Созвонились',
  followup: 'Напомнил',
  meeting: 'Встретились',
};

/** Итоги на выбор: обычный для типа шага, «Ответил» (если ход был мой) и быстрые, без повторов. */
export const resultPicks = (usual: string, waited: boolean): string[] => [
  ...new Set([usual, ...(waited ? WAITING_RESULTS : ['Ответил', ...QUICK_RESULTS])]),
];

export const DEFAULT_NEXT_TYPE: TNextType = 'message';

export const isNextOwner = (v: unknown): v is TNextOwner => NEXT_OWNERS.includes(v as TNextOwner);
export const isNextType = (v: unknown): v is TNextType => NEXT_TYPES.includes(v as TNextType);

/**
 * «Чей ход» и метка «жду ответа» (waitingSince) всегда совпадают: ждём клиента, пока метка стоит.
 * Метка главная, потому что её ставит и снимает ещё и старый интерфейс.
 */
export const ownerFromWaiting = (waitingSince: number | null): TNextOwner =>
  waitingSince ? 'client' : 'me';

/** Метка «жду ответа» после явного выбора «Чей ход». Уже стоящую метку не сдвигаем. */
export const waitingFromOwner = (
  owner: TNextOwner,
  current: number | null,
  now: number,
): number | null => (owner === 'client' ? (current ?? now) : null);
