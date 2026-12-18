import { MS_PER_DAY, MS_PER_MINUTE, MS_PER_SECOND } from './time';

const THINK_MINUTES = 3;
const ONLINE_SECONDS = 20;
const TOUCH_SECONDS = 10;
const KEEP_DAYS = 30;

/** «Совет» в карточке лида: очередь заданий и помощник на компьютере человека. */
export const ADVICE = {
  /** Начало ключа помощника: по нему видно, что это ключ CRM, и его находят сканеры секретов. */
  TOKEN_PREFIX: 'thlp_',
  NAME_MAX: 40,
  /** Сколько помощников (компьютеров) может быть у одного человека. */
  MAX_HELPERS: 5,
  /** Задание «думает» дольше этого: помечаем ошибкой, можно повторить. */
  THINK_TIMEOUT_MS: THINK_MINUTES * MS_PER_MINUTE,
  /** Помощник онлайн, если отзывался не позже этого. */
  ONLINE_MS: ONLINE_SECONDS * MS_PER_SECOND,
  /** Как часто записываем «помощник отозвался» (реже, чем он спрашивает: экономим записи в базу). */
  TOUCH_EVERY_MS: TOUCH_SECONDS * MS_PER_SECOND,
  /** Запросов в минуту на одного помощника (он спрашивает раз в 4 с). */
  RATE_PER_MINUTE: 40,
  RATE_WINDOW_MS: MS_PER_MINUTE,
  /** Длина ответа и текста ошибки. */
  RESULT_MAX: 8000,
  ERROR_MAX: 500,
  /** Сколько последних записей истории лида кладём в задание. */
  HISTORY_TAIL: 30,
  /** Старые советы чистим. */
  KEEP_MS: KEEP_DAYS * MS_PER_DAY,
} as const;
