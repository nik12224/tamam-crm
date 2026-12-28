import { MS_PER_DAY, MS_PER_MINUTE } from './time';

const SESSION_ABSOLUTE_DAYS = 30;
const SESSION_IDLE_DAYS = 14;
const TOUCH_MINUTES = 5;
const FAIL_WINDOW_MINUTES = 15;

/** Настройки входа, сессий и паролей. Числа держим здесь, а не в коде. */
export const AUTH = {
  /** Имя cookie: префикс __Host- требует Secure, Path=/ и запрещает Domain. */
  COOKIE: '__Host-session',
  /** Сессия живёт не дольше этого срока с момента входа. */
  SESSION_ABSOLUTE_MS: SESSION_ABSOLUTE_DAYS * MS_PER_DAY,
  /** Сессия без единого запроса столько времени умирает. */
  SESSION_IDLE_MS: SESSION_IDLE_DAYS * MS_PER_DAY,
  /** Как часто обновляем отметку «был здесь», чтобы не писать в базу на каждый запрос. */
  TOUCH_EVERY_MS: TOUCH_MINUTES * MS_PER_MINUTE,
  /** Максимум для PBKDF2 в Cloudflare Workers. Число хранится в самом хеше, его можно менять. */
  PBKDF2_ITERATIONS: 100_000,
  SALT_BYTES: 16,
  KEY_BYTES: 32,
  TOKEN_BYTES: 32,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 128,
  /** Минимум разных знаков в пароле: «aaaaaaaa» не годится. */
  PASSWORD_MIN_DISTINCT: 3,
  LOGIN_MIN: 3,
  LOGIN_MAX: 32,
  /** Сколько неверных попыток подряд допускается в окне. */
  MAX_FAILS: 5,
  FAIL_WINDOW_MS: FAIL_WINDOW_MINUTES * MS_PER_MINUTE,
  LOCK_MS: FAIL_WINDOW_MINUTES * MS_PER_MINUTE,
  /** Название устройства в списке сессий. */
  DEVICE_MAX: 120,
  /** Сессии, открытые внутри Telegram: гаснут вместе с его отключением. */
  TG_DEVICE: 'Telegram',
} as const;

/** Логин: латиница в нижнем регистре, цифры, точка, дефис, подчёркивание. */
export const LOGIN_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
