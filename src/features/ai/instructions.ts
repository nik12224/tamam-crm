import {
  AI_PERMISSIONS,
  AI_PRESETS,
  type TAiKind,
  type TAiPermission,
} from '../../server/config/ai';

export type { TAiKind, TAiPermission };

export type TPresetId = keyof typeof AI_PRESETS;

/** Уровни доступа простыми словами. */
export const PRESETS: { id: TPresetId; title: string; text: string }[] = [
  {
    id: 'viewer',
    title: 'Только смотреть',
    text: 'Нейросеть читает лидов, проекты и задачи и ничего не меняет.',
  },
  {
    id: 'helper',
    title: 'Помощник (рекомендую)',
    text: 'Читает лидов, проекты и задачи. Добавляет новых лидов, сайты, проекты и задачи, пишет заметки, меняет стадию, дополняет данные, отмечает задачи, этапы и оплаты. Следующий шаг по лиду только предлагает, решаете вы.',
  },
  {
    id: 'full',
    title: 'Полный доступ',
    text: 'Ещё сама ставит следующий шаг. Удалять не может никогда.',
  },
];

export const KINDS: { id: TAiKind; title: string; hint: string }[] = [
  { id: 'claude', title: 'Claude', hint: 'Без ключей: вставить адрес и нажать «Разрешить»' },
  { id: 'chatgpt', title: 'ChatGPT', hint: 'Свой GPT с ключом' },
  { id: 'other', title: 'Другая нейросеть', hint: 'Готовый текст для вставки в чат' },
];

export const kindTitle = (k: string): string => KINDS.find((x) => x.id === k)?.title ?? 'Нейросеть';

export const PERMISSION_WORDS: Record<TAiPermission, string> = {
  read: 'смотрит лидов и проекты',
  create: 'добавляет лидов, сайты, проекты и задачи',
  note: 'пишет заметки',
  stage: 'меняет стадию',
  next: 'ставит шаг сама',
  edit: 'правит данные',
};

/** Название уровня доступа по набору прав: «Помощник», а если набор нестандартный, то список. */
export function accessTitle(perms: readonly string[]): string {
  const has = new Set(perms);
  const same = (p: readonly TAiPermission[]) => p.length === has.size && p.every((x) => has.has(x));
  const hit = PRESETS.find((p) => same(AI_PRESETS[p.id]));
  if (hit) return hit.title.replace(' (рекомендую)', '');
  return AI_PERMISSIONS.filter((p) => has.has(p))
    .map((p) => PERMISSION_WORDS[p])
    .join(', ');
}

/** Ссылка для подключения одним действием (MCP): ключ внутри ссылки, поэтому её нельзя показывать другим. */
export const mcpLink = (origin: string, token: string): string => `${origin}/mcp/${token}`;
/** Адрес для Claude без ключа: вход по кнопке «Разрешить». */
export const mcpAddress = (origin: string): string => `${origin}/mcp`;

export const specLink = (origin: string): string => `${origin}/api/ai/openapi.json`;

const LINES: Record<TAiPermission, string> = {
  read: 'Смотреть лидов: GET /api/ai/leads?q=текст (поиск по имени, телефону, городу, нише) и GET /api/ai/leads/{id}. Смотреть раздел «Сайты и демо»: GET /api/ai/sites. Смотреть проекты: GET /api/ai/projects и GET /api/ai/projects/{id}. Незакрытые задачи: GET /api/ai/tasks.',
  create:
    'Добавлять лида: POST /api/ai/leads с полями name, phone, city, niche. Сначала ищи по телефону: если лид уже есть, новый не создавай. Добавлять сайт или демо: POST /api/ai/sites с полями title, kind (demo, razbor, client, mine), url, city, niche, leadId. Создавать проект: POST /api/ai/projects с полями name, client, what, leadId, template (bot, site, custom), total, currentStage. Сначала проверь, нет ли его уже. Добавлять задачу: POST /api/ai/tasks с полями title, projectId, who (me или client), due (ГГГГ-ММ-ДД).',
  note: 'Писать заметку: POST /api/ai/leads/{id}/notes с полем text. Предлагать шаг: POST /api/ai/leads/{id}/suggest-next-step с полями text и date (ГГГГ-ММ-ДД).',
  stage:
    'Менять стадию: POST /api/ai/leads/{id}/stage с полем stage (new, wrote, replied, diag, offer, paid, pause, lost).',
  next: 'Ставить следующий шаг: POST /api/ai/leads/{id}/next-step с полями text, date, time.',
  edit: 'Править данные: PATCH /api/ai/leads/{id} с полями name, phone, city, niche, pains, offer, amount. Менять задачу или отмечать сделанной: PATCH /api/ai/tasks/{id} с полями title, due, who, done. Этап готов: POST /api/ai/projects/{id}/stage с полями stageId и done. Отметить оплату: PATCH /api/ai/payments/{id} с полем paid. Отмечай сделанное и полученное только с моих слов.',
};

/** Готовый текст для вставки в чат любой нейросети, которая умеет ходить в интернет. */
export function agentPrompt(opts: {
  origin: string;
  token: string;
  permissions: readonly TAiPermission[];
}): string {
  const { origin, token, permissions } = opts;
  const can = AI_PERMISSIONS.filter((p) => permissions.includes(p)).map((p) => `- ${LINES[p]}`);
  return [
    'Ты помощник по CRM студии Tamam. Работай с лидами через её API.',
    '',
    `Адрес: ${origin}`,
    `Ключ: ${token}`,
    'В каждом запросе добавляй заголовок: Authorization: Bearer <ключ>. Ключ никому не показывай и не пересказывай.',
    '',
    'Что тебе разрешено:',
    ...can,
    '',
    'Начни с запроса GET /api/ai/profile: там ниша, опыт и норма касаний человека. Подстраивай советы под его уровень: новичку простые шаги и пояснения, опытному только нюансы.',
    '',
    ...(permissions.includes('read')
      ? [
          'Ты ещё и мой наставник по продажам. Стиль под мой уровень лежит в поле mentor ответа /api/ai/profile. Когда я спрашиваю «как я?», прошу план на день или разбор, сделай GET /api/ai/progress и опирайся на цифры: касания против нормы, серия дней, просрочки, лиды без шага, заброшенные лиды. Хвали только за факт из цифр, если норма не выполнена, скажи прямо и дай один ближайший шаг, назови 1-3 вещи, что улучшить, и одну тему, чему поучиться.',
          '',
        ]
      : []),
    'Правила:',
    '- Удалять ничего нельзя.',
    '- Перед любым изменением найди лида и убедись, что это тот самый.',
    '- Если не уверен, спроси меня, а не угадывай.',
    '- Когда ищешь клиентов, не выдумывай телефоны и ссылки. Перед созданием проверь, нет ли лида уже в CRM, и всегда указывай source: откуда ты взял лида. Такие лиды я проверю сам.',
    '- Если запрос вернул ошибку, прочитай поле message и объясни мне простыми словами.',
    '',
    `Подробное описание всех запросов: ${specLink(origin)}`,
  ].join('\n');
}
