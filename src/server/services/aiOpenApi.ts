import { SITE_KINDS } from '../domain/site';
import { STAGES } from '../domain/stages';
import { NEXT_TYPES } from '../domain/nextAction';

const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string' },
  description: 'Номер лида (поле id)',
};

const json = (schema: object) => ({ required: true, content: { 'application/json': { schema } } });
const ok = (description: string) => ({ '200': { description } });

/** Описание API для нейросетей (OpenAPI 3.1): его можно вставить ссылкой в ChatGPT и другие. */
export function buildOpenApi(origin: string): object {
  const next = {
    type: 'object',
    required: ['text'],
    properties: {
      text: { type: 'string', description: 'Что сделать' },
      date: { type: 'string', description: 'Срок, ГГГГ-ММ-ДД' },
      time: { type: 'string', description: 'Время, ЧЧ:ММ' },
      type: { type: 'string', enum: [...NEXT_TYPES] },
    },
  };
  return {
    openapi: '3.1.0',
    info: {
      title: 'Tamam CRM для нейросетей',
      version: '1.0.0',
      description:
        'Лиды в CRM Tamam. Можно смотреть лидов, добавлять заметки и новых лидов, менять стадию, смотреть и пополнять раздел «Сайты и демо». Удалять нельзя. Какие действия разрешены, зависит от ключа. Нейросеть ещё и наставник человека по продажам: стиль под уровень в /api/ai/profile (поле mentor), цифры для проверки в /api/ai/progress.',
    },
    servers: [{ url: origin }],
    security: [{ bearer: [] }],
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } },
    paths: {
      '/api/ai/profile': {
        get: {
          operationId: 'getProfile',
          summary:
            'Профиль человека из настройки CRM: ниша, опыт, каналы, норма касаний. Вызовите в начале работы и подстройте советы под уровень',
          responses: ok('Профиль'),
        },
      },
      '/api/ai/progress': {
        get: {
          operationId: 'getProgress',
          summary:
            'Мои успехи для наставника: касания сегодня и за неделю против нормы, серия, просрочки, лиды без шага, заброшенные лиды, воронка. Проверяйте человека по этим цифрам',
          responses: ok('Цифры'),
        },
      },
      '/api/ai/ping': {
        get: { operationId: 'ping', summary: 'Проверка ключа', responses: ok('Ключ работает') },
      },
      '/api/ai/leads': {
        get: {
          operationId: 'listLeads',
          summary: 'Список лидов. Параметр q ищет по имени, телефону, городу и нише',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'stage', in: 'query', schema: { type: 'string', enum: [...STAGES] } },
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
          ],
          responses: ok('Лиды'),
        },
        post: {
          operationId: 'createLead',
          summary: 'Добавить лида. Если такой телефон уже есть, вернётся ошибка duplicate',
          requestBody: json({
            type: 'object',
            required: ['name'],
            properties: {
              name: { type: 'string' },
              phone: { type: 'string' },
              city: { type: 'string' },
              niche: { type: 'string' },
              pains: { type: 'string' },
              source: {
                type: 'string',
                description:
                  'Откуда взят лид (ссылка). Заполняйте, если нашли лида поиском: он получит пометку «проверьте»',
              },
              links: { type: 'array', items: { type: 'string' } },
              allowDuplicate: { type: 'boolean' },
            },
          }),
          responses: { '201': { description: 'Лид создан' } },
        },
      },
      '/api/ai/leads/{id}': {
        get: {
          operationId: 'getLead',
          summary: 'Лид и последняя история',
          parameters: [idParam],
          responses: ok('Лид'),
        },
        patch: {
          operationId: 'updateLead',
          summary: 'Поправить данные лида',
          parameters: [idParam],
          requestBody: json({
            type: 'object',
            properties: {
              name: { type: 'string' },
              phone: { type: 'string' },
              city: { type: 'string' },
              niche: { type: 'string' },
              pains: { type: 'string' },
              offer: { type: 'string' },
              amount: { type: 'string' },
            },
          }),
          responses: ok('Лид обновлён'),
        },
      },
      '/api/ai/leads/{id}/notes': {
        post: {
          operationId: 'addNote',
          summary: 'Добавить заметку в историю лида',
          parameters: [idParam],
          requestBody: json({
            type: 'object',
            required: ['text'],
            properties: { text: { type: 'string' } },
          }),
          responses: { '201': { description: 'Заметка добавлена' } },
        },
      },
      '/api/ai/leads/{id}/stage': {
        post: {
          operationId: 'changeStage',
          summary: 'Сменить стадию',
          parameters: [idParam],
          requestBody: json({
            type: 'object',
            required: ['stage'],
            properties: { stage: { type: 'string', enum: [...STAGES] } },
          }),
          responses: ok('Стадия изменена'),
        },
      },
      '/api/ai/leads/{id}/suggest-next-step': {
        post: {
          operationId: 'suggestNextStep',
          summary: 'Предложить следующий шаг. Запишется в историю, решает человек',
          parameters: [idParam],
          requestBody: json(next),
          responses: ok('Предложение записано'),
        },
      },
      '/api/ai/leads/{id}/next-step': {
        post: {
          operationId: 'setNextStep',
          summary: 'Поставить следующий шаг (нужно отдельное разрешение)',
          parameters: [idParam],
          requestBody: json(next),
          responses: ok('Шаг поставлен'),
        },
      },
      '/api/ai/sites': {
        get: {
          operationId: 'listSites',
          summary:
            'Раздел «Сайты и демо». Параметр q ищет по названию, адресу, городу и нише, leadId оставляет сайты одного лида',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'leadId', in: 'query', schema: { type: 'string' } },
          ],
          responses: ok('Сайты'),
        },
        post: {
          operationId: 'addSite',
          summary:
            'Добавить сайт, демо или разбор. Если такой адрес уже есть, вернётся ошибка duplicate',
          requestBody: json({
            type: 'object',
            required: ['title'],
            properties: {
              title: { type: 'string' },
              kind: { type: 'string', enum: [...SITE_KINDS] },
              url: { type: 'string', description: 'Начинается с https://' },
              city: { type: 'string' },
              niche: { type: 'string' },
              note: { type: 'string' },
              leadId: { type: 'string', description: 'Лид, для которого сделан сайт' },
            },
          }),
          responses: { '201': { description: 'Сайт добавлен' } },
        },
      },
    },
  };
}
