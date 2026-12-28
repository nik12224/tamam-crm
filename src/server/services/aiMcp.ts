/**
 * MCP для нейросетей (протокол Model Context Protocol, JSON-RPC по HTTP, без сеансов).
 * Тонкий слой над services/aiActions: права, проверки и журнал те же, что у REST.
 */
import { z } from 'zod';
import { AI } from '../config/ai';
import { MENTOR_INSTRUCTIONS, MENTOR_PROMPTS } from '../domain/mentor';
import { SITE_KINDS } from '../domain/site';
import { DEFAULT_FUNNEL, type TFunnel } from '../domain/funnel';
import { LIMITS } from '../config/limits';
import { HttpError } from '../lib/http';
import {
  aiCreateSchema,
  aiEditSchema,
  aiNextSchema,
  aiSiteCreateSchema,
  aiSiteListQuery,
} from '../validation/ai';
import { text } from '../validation/common';
import { stageRef } from '../validation/funnel';
import {
  addNote,
  addSite,
  changeStage,
  createLeadAi,
  getLead,
  getProfile,
  listLeads,
  listSites,
  setNext,
  suggestNext,
  updateFields,
  type IAiContext,
} from './aiActions';
import { PROJECT_TOOLS } from './aiMcpProjects';
import { getProgress } from './aiProgress';
import { str, type ITool } from './aiTool';

const JSON_RPC = '2.0';

/** Что нейросеть узнаёт при подключении: как работать с этой CRM. */
const INSTRUCTIONS = [
  'Это Tamam CRM: личная CRM человека, который продаёт свои услуги.',
  '1. Начните с get_profile: там ниша, опыт и норма касаний. Подстраивайте советы под уровень: новичку простые шаги и пояснения, почему так, опытному только нюансы. Если настройка не пройдена, спросите человека, чем он занимается.',
  '2. Лида ищите через list_leads, дальше работайте по id. Удалять нельзя. Стадии воронки человек настраивает сам: их ключи и названия в get_profile (stages), называйте их его словами.',
  '3. Следующий шаг лучше предлагать (suggest_next_step), а не ставить.',
  '4. Правьте точечно: ссылки и доп. номера добавляйте и убирайте через addLinks, removeLinks, addContacts, removeContacts. Не переписывайте то, что человек не просил менять.',
  '5. Поиск клиентов: ищите настоящие компании в открытых источниках (карты, 2ГИС, сайты, соцсети). Не выдумывайте телефоны и ссылки: нет данных, оставьте поле пустым. Перед созданием проверьте list_leads по названию или телефону, чтобы не плодить дубли. Каждого найденного создавайте через create_lead и обязательно заполняйте source (откуда взяли). Не больше, чем попросил человек. Он проверит их в CRM.',
  '6. Пишите по-русски, коротко, без длинных тире.',
  ...MENTOR_INSTRUCTIONS,
  '9. Сайты и демо: готовый сайт, демо или разбор добавляйте через add_site, а не в ссылки лида. Если он сделан для лида, передайте leadId: сайт появится и в карточке лида. Сначала проверьте list_sites, чтобы не добавить повтор.',
  '10. Задачи и проекты: проект это заказ в работе, дорога из этапов с задачами и оплатами. Перед созданием проверьте list_projects. Дела на сегодня смотрите в list_tasks вместе с шагами лидов. Чего ждём от клиента, заводите задачей с who client. Отмечать задачу сделанной, этап готовым, а деньги полученными можно только со слов человека. Удалять нельзя.',
].join('\n');
const RPC_CODE = { PARSE: -32700, INVALID: -32600, METHOD: -32601, PARAMS: -32602 } as const;

interface IRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const idArg = z.string().trim().min(1);
const withId = <S extends z.ZodRawShape>(shape: S) => z.object({ id: idArg, ...shape });

const idProp = { id: str('Номер лида (поле id из списка)') };
const nextProps = {
  text: str('Что сделать'),
  date: str('Срок, ГГГГ-ММ-ДД'),
  time: str('Время, ЧЧ:ММ'),
};

const stageProp = (funnel: TFunnel) => ({
  type: 'string',
  enum: funnel.map((s) => s.key),
  description: `Стадия: ${funnel.map((s) => `${s.key} «${s.name}»`).join(', ')}`,
});
const listLeadsSchema = (funnel: TFunnel) => ({
  type: 'object',
  properties: {
    q: str('Что искать'),
    stage: stageProp(funnel),
    limit: { type: 'integer', description: `Сколько показать, до ${AI.LIST_MAX}` },
  },
});
const changeStageSchema = (funnel: TFunnel) => ({
  type: 'object',
  required: ['id', 'stage'],
  properties: { ...idProp, stage: stageProp(funnel) },
});

const TOOLS: ITool[] = [
  {
    name: 'list_leads',
    description:
      'Показать лидов CRM. Параметр q ищет по имени, телефону, городу и нише. Параметр stage оставляет одну стадию. У кого client true, тот уже заплатил: это клиент, работа с ним в list_projects.',
    permission: 'read',
    schema: listLeadsSchema(DEFAULT_FUNNEL),
    schemaFor: listLeadsSchema,
    run: (ctx, a) =>
      listLeads(
        ctx,
        z
          .object({
            q: z.string().optional(),
            stage: stageRef.optional(),
            limit: z.number().int().min(1).max(AI.LIST_MAX).optional(),
          })
          .parse(a),
      ),
  },
  {
    name: 'get_lead',
    description: 'Открыть одного лида: все поля и последняя история.',
    permission: 'read',
    schema: { type: 'object', required: ['id'], properties: idProp },
    run: (ctx, a) => getLead(ctx, withId({}).parse(a).id),
  },
  {
    name: 'get_profile',
    description:
      'Профиль человека из настройки CRM: ниша, чем занимается, опыт и навык, каналы, норма касаний и на чём сделать упор в советах. Вызовите в начале работы.',
    permission: 'read',
    schema: { type: 'object', properties: {} },
    run: (ctx) => getProfile(ctx),
  },
  {
    name: 'get_progress',
    description:
      'Мои успехи: касания сегодня и за 7 дней против нормы, серия дней с нормой, просроченные шаги, лиды без шага, ждут ответа, заброшенные лиды, воронка по стадиям, новые лиды и открытия демо за неделю. Для наставника: проверяйте человека по этим цифрам.',
    permission: 'read',
    schema: { type: 'object', properties: {} },
    run: (ctx) => getProgress(ctx),
  },
  {
    name: 'list_sites',
    description:
      'Показать раздел «Сайты и демо»: сайты, демо и разборы человека. Параметр q ищет по названию, адресу, городу и нише. Параметр leadId оставляет сайты одного лида.',
    permission: 'read',
    schema: {
      type: 'object',
      properties: { q: str('Что искать'), leadId: str('Номер лида (поле id из списка лидов)') },
    },
    run: (ctx, a) => listSites(ctx, aiSiteListQuery.strict().parse(a)),
  },
  {
    name: 'create_lead',
    description:
      'Добавить нового лида. Если такой телефон уже есть, вернётся ошибка: не создавайте дубликат, а откройте существующего лида.',
    permission: 'create',
    schema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: str('Название или имя'),
        phone: str('Телефон'),
        city: str('Город'),
        niche: str('Ниша'),
        pains: str('Боли клиента'),
        source: str(
          'Где вы нашли этого лида (ссылка на карточку компании или сайт). Обязательно заполняйте, если нашли лида поиском: он получит пометку «проверьте».',
        ),
        links: {
          type: 'array',
          items: { type: 'string' },
          description: 'Ссылки: сайт, Instagram, Telegram, 2ГИС',
        },
        allowDuplicate: { type: 'boolean', description: 'Только если человек подтвердил дубль' },
      },
    },
    run: (ctx, a) => createLeadAi(ctx, aiCreateSchema.parse(a)),
  },
  {
    name: 'add_site',
    description:
      'Добавить сайт, демо или разбор в раздел «Сайты и демо». Если он сделан для лида, передайте leadId: сайт появится и в карточке лида. Если такой адрес уже есть, вернётся ошибка: второй раз не добавляйте.',
    permission: 'create',
    schema: {
      type: 'object',
      required: ['title'],
      properties: {
        title: str('Название, как его увидит человек в списке'),
        kind: {
          type: 'string',
          enum: [...SITE_KINDS],
          description:
            'Тип: demo (демо для лида, по умолчанию), razbor (разбор), client (сайт клиента), mine (свой сайт)',
        },
        url: str('Адрес, начинается с https://'),
        city: str('Город'),
        niche: str('Ниша'),
        note: str('Заметка: что это и для чего'),
        leadId: str('Номер лида (поле id из списка лидов), если сайт сделан для него'),
      },
    },
    run: (ctx, a) => addSite(ctx, aiSiteCreateSchema.parse(a)),
  },
  {
    name: 'add_note',
    description: 'Записать заметку в историю лида.',
    permission: 'note',
    schema: {
      type: 'object',
      required: ['id', 'text'],
      properties: { ...idProp, text: str('Заметка') },
    },
    run: (ctx, a) => {
      const v = withId({ text: text(LIMITS.LONG).min(1) }).parse(a);
      return addNote(ctx, v.id, v.text);
    },
  },
  {
    name: 'change_stage',
    description:
      'Сменить стадию лида. Стадии у каждого человека свои: ключи и названия в get_profile.',
    permission: 'stage',
    schema: changeStageSchema(DEFAULT_FUNNEL),
    schemaFor: changeStageSchema,
    run: (ctx, a) => {
      const v = withId({ stage: stageRef }).parse(a);
      return changeStage(ctx, v.id, v.stage);
    },
  },
  {
    name: 'suggest_next_step',
    description:
      'Предложить следующий шаг по лиду. Предложение попадёт в историю, а человек сам решит, ставить ли его.',
    permission: 'note',
    schema: { type: 'object', required: ['id', 'text'], properties: { ...idProp, ...nextProps } },
    run: (ctx, a) => {
      const { id, ...rest } = withId({}).passthrough().parse(a);
      return suggestNext(ctx, id, aiNextSchema.parse(rest));
    },
  },
  {
    name: 'set_next_step',
    description: 'Поставить следующий шаг лида. Работает только если человек это разрешил.',
    permission: 'next',
    schema: { type: 'object', required: ['id', 'text'], properties: { ...idProp, ...nextProps } },
    run: (ctx, a) => {
      const { id, ...rest } = withId({}).passthrough().parse(a);
      return setNext(ctx, id, aiNextSchema.parse(rest));
    },
  },
  {
    name: 'update_lead',
    description:
      'Поправить данные лида. Текстовые поля заменяются целиком. Ссылки и дополнительные номера (директор, менеджер) добавляются и убираются точечно, остальные не трогаются. Удалить лида нельзя.',
    permission: 'edit',
    schema: {
      type: 'object',
      required: ['id'],
      properties: {
        ...idProp,
        name: str('Название'),
        phone: str('Телефон'),
        city: str('Город'),
        niche: str('Ниша'),
        pains: str('Боли'),
        offer: str('Предложение'),
        amount: str('Сумма'),
        approach: str('Подход к клиенту'),
        tone: str('Тон общения'),
        last: str('Последнее сообщение'),
        decided: str('Кто принимает решение'),
        waits: str('Чего ждём'),
        addLinks: {
          type: 'array',
          items: { type: 'string' },
          description: 'Добавить ссылки (Instagram, Telegram, сайт)',
        },
        removeLinks: { type: 'array', items: { type: 'string' }, description: 'Убрать ссылки' },
        addContacts: {
          type: 'array',
          description: 'Добавить дополнительные номера с подписью',
          items: {
            type: 'object',
            required: ['phone'],
            properties: { phone: str('Номер'), label: str('Подпись: директор, менеджер') },
          },
        },
        removeContacts: {
          type: 'array',
          items: { type: 'string' },
          description: 'Номера, которые убрать',
        },
      },
    },
    run: (ctx, a) => {
      const { id, ...rest } = withId({}).passthrough().parse(a);
      return updateFields(ctx, id, aiEditSchema.parse(rest));
    },
  },
  ...PROJECT_TOOLS,
];

/** Понятный текст ошибки для нейросети: что не так и что делать. */
function errorText(err: unknown): string {
  if (err instanceof HttpError) {
    const d = err.details as
      { message?: string; fields?: { path: string; message: string }[] } | undefined;
    if (d?.message) return d.message;
    if (err.code === 'not_found') return 'Лид не найден. Проверьте id через list_leads.';
    if (err.code === 'validation')
      return `Неверные данные: ${(d?.fields ?? []).map((f) => `${f.path} ${f.message}`).join('; ')}`;
    return err.code;
  }
  if (err instanceof z.ZodError)
    return `Неверные данные: ${err.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`;
  return 'Не получилось. Попробуйте ещё раз.';
}

const reply = (id: IRpcRequest['id'], result: unknown) => ({
  jsonrpc: JSON_RPC,
  id: id ?? null,
  result,
});
const fail = (id: IRpcRequest['id'], code: number, message: string) => ({
  jsonrpc: JSON_RPC,
  id: id ?? null,
  error: { code, message },
});

/** Сценарии наставника читают цифры CRM, поэтому нужны права на чтение. */
const canRead = (ctx: IAiContext): boolean => ctx.token.permissions.includes('read');

/** Один запрос JSON-RPC. Для уведомлений (без id) ответа нет. */
export async function handleRpc(ctx: IAiContext, msg: IRpcRequest): Promise<object | null> {
  if (msg.jsonrpc !== JSON_RPC || typeof msg.method !== 'string')
    return fail(msg.id, RPC_CODE.INVALID, 'Неверный запрос');
  const notification = msg.id === undefined;
  switch (msg.method) {
    case 'initialize': {
      const asked = String(msg.params?.protocolVersion ?? '');
      const version = (AI.MCP_VERSIONS as readonly string[]).includes(asked)
        ? asked
        : AI.MCP_VERSIONS[0];
      return reply(msg.id, {
        protocolVersion: version,
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: 'tamam-crm', version: '1.0.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return reply(msg.id, {});
    case 'tools/list': {
      const { stages } = await ctx.repos.funnel.get();
      return reply(msg.id, {
        tools: TOOLS.filter((t) => ctx.token.permissions.includes(t.permission)).map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.schemaFor?.(stages) ?? t.schema,
        })),
      });
    }
    case 'prompts/list':
      return reply(msg.id, {
        prompts: canRead(ctx)
          ? MENTOR_PROMPTS.map(({ name, title, description }) => ({ name, title, description }))
          : [],
      });
    case 'prompts/get': {
      const prompt = MENTOR_PROMPTS.find((p) => p.name === msg.params?.name);
      if (!prompt || !canRead(ctx)) return fail(msg.id, RPC_CODE.PARAMS, 'Нет такого сценария');
      return reply(msg.id, {
        description: prompt.description,
        messages: [{ role: 'user', content: { type: 'text', text: prompt.text } }],
      });
    }
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return fail(msg.id, RPC_CODE.PARAMS, 'Нет такого действия');
      try {
        const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
        const data = await tool.run(ctx, args);
        return reply(msg.id, { content: [{ type: 'text', text: JSON.stringify(data) }] });
      } catch (err) {
        return reply(msg.id, { content: [{ type: 'text', text: errorText(err) }], isError: true });
      }
    }
    default:
      return notification ? null : fail(msg.id, RPC_CODE.METHOD, 'Неизвестный метод');
  }
}

export const MCP_PARSE_ERROR = fail(null, RPC_CODE.PARSE, 'Не удалось прочитать запрос');
