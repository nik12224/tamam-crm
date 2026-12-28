/** Пределы вкладок проекта: доступы, продления, файлы. */
export const EXTRAS_LIMITS = {
  /** Название доступа, продления, файла. */
  TITLE: 200,
  LOGIN: 200,
  /** Пароль или ключ целиком. */
  PASSWORD: 1000,
  URL: 2000,
  MIME: 120,
  /** За сколько дней до срока самое большее напоминаем. */
  REMIND_DAYS: 90,
} as const;

/** За сколько дней напомнить: что предлагаем на выбор. */
export const REMIND_CHOICES = { DAY: 1, FEW: 3, WEEK: 7, TWO_WEEKS: 14, MONTH: 30 } as const;
/** Если человек не выбрал своё. */
export const DEFAULT_REMIND_DAYS: number = REMIND_CHOICES.WEEK;

const MB = 1_000_000;
const MAX_FILE_MB = 10;
const OWNER_FILES_MB = 100;
const ALL_FILES_MB = 250;
/** Самый большой файл, байт. */
export const MAX_FILE_BYTES = MAX_FILE_MB * MB;
/** Сколько места под файлы у одного человека, байт. */
export const OWNER_FILES_BYTES = OWNER_FILES_MB * MB;
/** Сколько файлов во всей базе: у D1 на бесплатном тарифе 500 МБ, остальное нужно самой CRM. */
export const ALL_FILES_BYTES = ALL_FILES_MB * MB;
/**
 * Файл лежит в базе частями: строка D1 не больше 2 МБ. Часть кратна трём байтам,
 * поэтому каждая превращается в base64 и обратно сама по себе.
 */
export const FILE_PART_BYTES = 750_000;
const B64_IN = 3;
const B64_OUT = 4;
export const base64Length = (bytes: number): number => Math.ceil(bytes / B64_IN) * B64_OUT;
export const partCount = (size: number): number => Math.ceil(size / FILE_PART_BYTES);
