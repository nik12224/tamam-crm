import { MS_PER_MINUTE, MS_PER_SECOND } from './time';

const TOUCH_SECONDS = 30;

/** Что можно разрешить нейросети. Удаления нет ни у кого. */
export const AI_PERMISSIONS = ['read', 'create', 'note', 'stage', 'next', 'edit'] as const;
export type TAiPermission = (typeof AI_PERMISSIONS)[number];

/** Простыми словами: показывается в интерфейсе и в ответе 403. */
export const AI_PERMISSION_LABELS: Record<TAiPermission, string> = {
  read: 'смотреть лидов, проекты и задачи',
  create: 'добавлять новых лидов, сайты, проекты и задачи',
  note: 'писать заметки и предлагать следующий шаг',
  stage: 'менять стадию',
  next: 'самой ставить следующий шаг',
  edit: 'править данные лида (имя, телефоны, ссылки, город, боли и т.д.), проекты, задачи и оплаты',
};

/** Готовые уровни доступа для тех, кто не хочет разбираться в галочках. */
export const AI_PRESETS: Record<'viewer' | 'helper' | 'full', readonly TAiPermission[]> = {
  viewer: ['read'],
  helper: ['read', 'create', 'note', 'stage', 'edit'],
  full: AI_PERMISSIONS,
};

export const AI_KINDS = ['claude', 'chatgpt', 'other'] as const;
export type TAiKind = (typeof AI_KINDS)[number];

export const AI = {
  /** Начало токена: по нему видно, что это ключ CRM, и его находят сканеры секретов. */
  TOKEN_PREFIX: 'tcrm_',
  NAME_MAX: 40,
  /** Сколько токенов может быть у одного человека. */
  MAX_TOKENS: 10,
  /** Запросов в минуту на один токен. */
  RATE_PER_MINUTE: 60,
  RATE_WINDOW_MS: MS_PER_MINUTE,
  /** Как часто обновляем «последнее обращение». */
  TOUCH_EVERY_MS: TOUCH_SECONDS * MS_PER_SECOND,
  LIST_DEFAULT: 50,
  LIST_MAX: 200,
  /** Сколько последних записей истории отдаём нейросети. */
  HISTORY_TAIL: 30,
  LOG_LIST: 40,
  SUMMARY_MAX: 300,
  /** Сколько дополнительных номеров можно передать за раз. */
  CONTACTS_MAX: 10,
  /** Где нейросеть нашла лида: ссылка или название источника. */
  SOURCE_MAX: 300,
  PHONE_DIGITS_MIN: 5,
  /** Сколько задач и оплат можно передать на один этап нового проекта. */
  STAGE_TASKS_MAX: 30,
  STAGE_PAYMENTS_MAX: 5,
  /** Длина строки поиска по сайтам и проектам. */
  SITE_QUERY_MAX: 100,
  /** Версии протокола MCP, которые умеем. */
  MCP_VERSIONS: ['2025-06-18', '2025-03-26', '2024-11-05'],
} as const;
