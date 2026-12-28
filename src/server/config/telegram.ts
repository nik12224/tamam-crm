import { MINUTES_PER_HOUR, MS_PER_DAY, MS_PER_MINUTE, MS_PER_SECOND } from './time';

const CODE_MINUTES = 10;
const WAIT_MINUTES = 30;
const DRAFT_DAYS = 2;
const TIMEOUT_SECONDS = 8;
const INIT_DATA_MINUTES = 5;
const DEMO_FRESH_MINUTES = 30;

/** Бот Telegram: привязка к человеку, черновики, пределы. */
export const TELEGRAM = {
  API: 'https://api.telegram.org',
  WEBHOOK_PATH: '/tg/webhook',
  /** Страница, которую открывает Telegram: входит и ведёт в CRM. */
  APP_PATH: '/tg/app',
  APP_PAGE: '/tg-app.html',
  APP_CSP: "frame-ancestors 'self' https://web.telegram.org",
  /** Сколько действует подпись Telegram: дальше CRM надо открыть из бота заново. */
  INIT_DATA_MS: INIT_DATA_MINUTES * MS_PER_MINUTE,
  INIT_DATA_MAX: 4096,
  SECRET_HEADER: 'X-Telegram-Bot-Api-Secret-Token',
  /** Какие события присылает Telegram: сообщения и нажатия кнопок. */
  UPDATES: ['message', 'callback_query'],
  /** Код в ссылке «Подключить»: 128 бит, работает один раз. */
  CODE_LENGTH: 32,
  CODE_MS: CODE_MINUTES * MS_PER_MINUTE,
  /** Сколько ждём текст после «Свой вариант»: позже сообщение снова считается новым лидом. */
  WAIT_MS: WAIT_MINUTES * MS_PER_MINUTE,
  /** Номер черновика в кнопке (в данных кнопки всего 64 байта). */
  DRAFT_ID_LENGTH: 16,
  /** Черновики и номера обработанных сообщений чистим. */
  KEEP_MS: DRAFT_DAYS * MS_PER_DAY,
  TIMEOUT_MS: TIMEOUT_SECONDS * MS_PER_SECOND,
  /** Сообщений и нажатий в минуту от одного человека. */
  RATE_PER_MINUTE: 60,
  RATE_WINDOW_MS: MS_PER_MINUTE,
  /** Самое длинное сообщение, которое разбираем как лида. */
  TEXT_MAX: 1500,
  /** Дел на одной странице «Сегодня» и кнопок с номерами в ряду. */
  PAGE: 10,
  NUMBERS_IN_ROW: 5,
  /** Обрезка длинных названий в списке. */
  LINE_MAX: 90,
  TOAST_MAX: 190,
} as const;

/** Уведомления, которые бот присылает сам. Проверка раз в минуту (wrangler.jsonc, triggers). */
export const NOTIFY = {
  /** Не больше отправок за одну проверку, остальное через минуту: у бесплатного Worker 50 обращений на запуск. */
  PER_RUN: 5,
  /** Опоздавшая сводка ещё нужна час, напоминание 15 минут, «открыл демо» полчаса. */
  DIGEST_LATE_MIN: MINUTES_PER_HOUR,
  STEP_LATE_MIN: 15,
  DEMO_FRESH_MS: DEMO_FRESH_MINUTES * MS_PER_MINUTE,
  /** Telegram не ответил: повторяем на следующей проверке, всего столько раз. */
  TRIES: 3,
  RETRY_AFTER_SECONDS: 50,
  /** Ночью «открыл демо» приходит без звука. Сводку и шаги человек назначил сам, они со звуком. */
  QUIET_FROM_HOUR: 22,
  QUIET_UNTIL_HOUR: 9,
} as const;
