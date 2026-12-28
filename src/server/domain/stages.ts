/** Ключи стадий, которые допускает CHECK в боевой таблице leads. Не менять без миграции. */
export const DB_STAGES = [
  'new',
  'wrote',
  'replied',
  'sms4',
  'warm',
  'razbor',
  'diag',
  'offer',
  'paid',
  'pause',
  'lost',
] as const;
export type TDbStage = (typeof DB_STAGES)[number];

/** Новая универсальная воронка из 8 стадий (утверждена 14.12). */
export const STAGES = [
  'new',
  'wrote',
  'replied',
  'diag',
  'offer',
  'paid',
  'pause',
  'lost',
] as const;
export type TStage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<TStage, string> = {
  new: 'Новый',
  wrote: 'Связались',
  replied: 'В диалоге',
  diag: 'Диагностика / созвон',
  offer: 'Предложение',
  paid: 'Ждём оплату',
  pause: 'Пауза',
  lost: 'Отказ',
};

/** Лид, который уже заплатил: из воронки он ушёл в проекты (см. isClient). */
export const CLIENT_LABEL = 'Клиент';

/** Названия стадий старого интерфейса, нужны для текста истории при переходе со старой стадии. */
const LEGACY_LABELS: Record<TDbStage, string> = {
  new: 'Новый',
  wrote: 'Написал',
  replied: 'Ответили',
  sms4: '4 смс отправлены',
  warm: 'Тёплый',
  razbor: 'На разбор',
  diag: 'Диагностика / созвон',
  offer: 'Предложение',
  paid: 'Оплата',
  pause: 'Пауза',
  lost: 'Отказ',
};

const LEGACY_TO_STAGE: Partial<Record<TDbStage, TStage>> = {
  sms4: 'wrote',
  warm: 'replied',
  razbor: 'diag',
};

/** Стадии, при которых лид ждёт ответа клиента (в старой базе ещё sms4). */
const WAITING_DB_STAGES: readonly TDbStage[] = ['wrote', 'sms4'];

export const isDbStage = (v: unknown): v is TDbStage => DB_STAGES.includes(v as TDbStage);
export const isLegacyStage = (s: TDbStage): boolean => s in LEGACY_TO_STAGE;
export const normalizeStage = (s: TDbStage): TStage => LEGACY_TO_STAGE[s] ?? (s as TStage);

/** Подпись для истории: старые ключи с пометкой, новые по новой воронке. */
export const stageLabel = (s: TDbStage): string =>
  isLegacyStage(s) ? LEGACY_LABELS[s] : STAGE_LABELS[s as TStage];

/**
 * Метка «жду ответа» при смене стадии, как в старом интерфейсе:
 * вход в «Связались» ставит метку, выход из ожидающей стадии снимает.
 */
export function waitingSinceAfterStageChange(
  prev: TDbStage,
  next: TStage,
  current: number | null,
  now: number,
): number | null {
  if (WAITING_DB_STAGES.includes(next)) return current ?? now;
  if (WAITING_DB_STAGES.includes(prev)) return null;
  return current;
}
