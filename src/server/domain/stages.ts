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

/** Лид, который уже заплатил: из воронки он ушёл в проекты (см. isClient). */
export const CLIENT_LABEL = 'Клиент';

/** Названия стадий старого интерфейса, которых больше нет: для истории при переходе с них. */
const LEGACY_LABELS: Partial<Record<TDbStage, string>> = {
  sms4: '4 смс отправлены',
  warm: 'Тёплый',
  razbor: 'На разбор',
};

const LEGACY_TO_STAGE: Partial<Record<TDbStage, TStage>> = {
  sms4: 'wrote',
  warm: 'replied',
  razbor: 'diag',
};

export const isDbStage = (v: unknown): v is TDbStage => DB_STAGES.includes(v as TDbStage);
export const isLegacyStage = (s: TDbStage): boolean => s in LEGACY_TO_STAGE;
export const normalizeStage = (s: TDbStage): TStage => LEGACY_TO_STAGE[s] ?? (s as TStage);

export const legacyLabel = (s: TDbStage): string => LEGACY_LABELS[s] ?? '';
