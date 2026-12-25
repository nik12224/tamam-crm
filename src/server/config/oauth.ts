import { MS_PER_DAY, MS_PER_MINUTE } from './time';

const CODE_MINUTES = 10;
const CLIENT_KEEP_DAYS = 30;

/** Вход нейросети в CRM по кнопке «Разрешить» (OAuth 2.1 с PKCE, как требует MCP). */
export const OAUTH = {
  /** Начало ключа продления: по нему видно, что это ключ CRM. */
  REFRESH_PREFIX: 'tcrr_',
  /** Сколько живёт одноразовый код после «Разрешить». */
  CODE_TTL_MS: CODE_MINUTES * MS_PER_MINUTE,
  /** Регистрации программ, которые так и не получили доступ, чистим через месяц. */
  CLIENT_KEEP_MS: CLIENT_KEEP_DAYS * MS_PER_DAY,
  NAME_MAX: 60,
  URI_MAX: 500,
  URIS_MAX: 5,
  STATE_MAX: 500,
  /** Длина code_verifier и code_challenge по RFC 7636. */
  CHALLENGE_MIN: 43,
  CHALLENGE_MAX: 128,
  /** Регистраций программ в минуту с одного адреса: мягкий предел против мусора. */
  REGISTER_PER_MINUTE: 20,
  SCOPE: 'crm',
} as const;

/** Уровни доступа на странице «Разрешить»: те же, что в мастере CRM. */
export const OAUTH_LEVELS = [
  {
    id: 'viewer',
    title: 'Только смотреть',
    text: 'Видит лидов, проекты и задачи, советует. Ничего не меняет.',
  },
  {
    id: 'helper',
    title: 'Помощник',
    text: 'Добавляет лидов, заметки, проекты и задачи, двигает по стадиям, правит карточки. Шаг по лиду только предлагает.',
  },
  {
    id: 'full',
    title: 'Полный доступ',
    text: 'Всё, что помощник, и сама ставит следующий шаг. Удалять не может никто.',
  },
] as const;

export type TOauthLevel = (typeof OAUTH_LEVELS)[number]['id'];
