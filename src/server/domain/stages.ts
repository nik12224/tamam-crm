/** Ключи стадий, которые допускает CHECK в боевой таблице leads. Не менять без миграции. */
export const DB_STAGES = ['new', 'wrote', 'replied', 'sms4', 'warm', 'razbor', 'diag', 'offer', 'paid', 'pause', 'lost'] as const;
export type DbStage = (typeof DB_STAGES)[number];

/** Новая универсальная воронка из 8 стадий (утверждена 14.12). */
export const STAGES = ['new', 'wrote', 'replied', 'diag', 'offer', 'paid', 'pause', 'lost'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  new: 'Новый',
  wrote: 'Связались',
  replied: 'В диалоге',
  diag: 'Диагностика / созвон',
  offer: 'Предложение',
  paid: 'Оплата',
  pause: 'Пауза',
  lost: 'Отказ',
};

/** Названия стадий старого интерфейса, нужны для текста истории при переходе со старой стадии. */
const LEGACY_LABELS: Record<DbStage, string> = {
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

const LEGACY_TO_STAGE: Partial<Record<DbStage, Stage>> = { sms4: 'wrote', warm: 'replied', razbor: 'diag' };

/** Стадии, при которых лид ждёт ответа клиента (в старой базе ещё sms4). */
const WAITING_DB_STAGES: readonly DbStage[] = ['wrote', 'sms4'];

export const isDbStage = (v: unknown): v is DbStage => DB_STAGES.includes(v as DbStage);
export const isLegacyStage = (s: DbStage): boolean => s in LEGACY_TO_STAGE;
export const normalizeStage = (s: DbStage): Stage => LEGACY_TO_STAGE[s] ?? (s as Stage);

/** Подпись для истории: старые ключи с пометкой, новые по новой воронке. */
export const stageLabel = (s: DbStage): string =>
  isLegacyStage(s) ? LEGACY_LABELS[s] : STAGE_LABELS[s as Stage];

/**
 * Метка «жду ответа» при смене стадии, как в старом интерфейсе:
 * вход в «Связались» ставит метку, выход из ожидающей стадии снимает.
 */
export function waitingSinceAfterStageChange(prev: DbStage, next: Stage, current: number | null, now: number): number | null {
  if (WAITING_DB_STAGES.includes(next)) return current ?? now;
  if (WAITING_DB_STAGES.includes(prev)) return null;
  return current;
}
