/** Ссылки-приглашения и регистрация по ним. */
export const INVITE = {
  /** Длина случайного кода в байтах: в ссылке вдвое больше знаков. Подобрать нельзя. */
  CODE_BYTES: 10,
  CODE_MAX: 64,
  /** Сколько работающих ссылок может быть одновременно. */
  MAX_ACTIVE: 10,
  USES_DEFAULT: 30,
  USES_MAX: 500,
  DAYS_DEFAULT: 14,
  DAYS_MAX: 90,
  NOTE_MAX: 60,
  NAME_MIN: 2,
  NAME_MAX: 60,
  EMAIL_MAX: 120,
  HANDLE_MAX: 64,
  /** Сколько людей показываем владельцу в списке. */
  PEOPLE_LIMIT: 500,
} as const;

/** Почта: что-то@что-то.зона, без пробелов. Письмом пока не проверяется. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Имя в Telegram без @: латиница, цифры, подчёркивание. */
export const TELEGRAM_RE = /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/;
/** Имя в Instagram без @: латиница, цифры, точка, подчёркивание. */
export const INSTAGRAM_RE = /^[a-zA-Z0-9._]{1,30}$/;
/** Номер WhatsApp: плюс и от 10 до 15 цифр. */
export const WHATSAPP_RE = /^\+\d{10,15}$/;
