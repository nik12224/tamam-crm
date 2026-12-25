import { z } from 'zod';
import { PHASE_LABELS, PHASES, TASK_SIDES } from '../domain/project';
import { PROJECT_TEMPLATES } from '../domain/projectTemplates';
import {
  aiProjectCreateSchema,
  aiProjectListQuery,
  aiStageMoveSchema,
  aiTaskListQuery,
} from '../validation/aiProject';
import { idSchema } from '../validation/common';
import {
  paymentCreateSchema,
  paymentPatchSchema,
  projectPatchSchema,
  stagesSchema,
  taskCreateSchema,
  taskPatchSchema,
} from '../validation/project';
import {
  addPayment,
  addTask,
  createProjectAi,
  getProject,
  listProjects,
  listTasks,
  moveProjectStage,
  setProjectStages,
  updatePayment,
  updateProject,
  updateTask,
} from './aiProjects';
import { str, type ITool } from './aiTool';

const splitId = (a: Record<string, unknown>) => {
  const { id, ...rest } = z.object({ id: idSchema }).passthrough().parse(a);
  return { id, rest };
};

const projectId = str('Номер проекта (поле id из list_projects)');
const stageId = str('Номер этапа (поле id этапа из get_project)');
const due = str('Срок, ГГГГ-ММ-ДД');
const yes = (description: string) => ({ type: 'boolean', description });
const rubles = { type: 'integer', description: 'Сумма в рублях, целое число' };
const who = {
  type: 'string',
  enum: [...TASK_SIDES],
  description: 'Кто делает: me (я, по умолчанию) или client (ждём от клиента)',
};
const phase = {
  type: 'string',
  enum: [...PHASES],
  description: `Часть дороги: ${PHASES.map((p) => `${p} (${PHASE_LABELS[p]})`).join(', ')}`,
};
const card = {
  name: str('Название проекта'),
  client: str('Как зовут клиента'),
  what: str('Что делаем, например: бот в WhatsApp'),
  due: str('Срок сдачи, ГГГГ-ММ-ДД'),
  note: str('Заметка к проекту'),
  leadId: str('Номер лида, для которого проект (поле id из list_leads)'),
};

/** Действия MCP для раздела «Задачи и проекты». */
export const PROJECT_TOOLS: ITool[] = [
  {
    name: 'list_projects',
    description:
      'Показать проекты: на каком этапе каждый, чего ждём от клиента, какие дела за человеком и сколько денег осталось получить. Параметр q ищет по названию, клиенту и тому, что делаем.',
    permission: 'read',
    schema: {
      type: 'object',
      properties: {
        q: str('Что искать'),
        leadId: str('Показать проекты одного лида'),
        status: {
          type: 'string',
          enum: ['active', 'done', 'all'],
          description: 'active: идут, done: закончены, all: все (по умолчанию)',
        },
      },
    },
    run: (ctx, a) => listProjects(ctx, aiProjectListQuery.parse(a)),
  },
  {
    name: 'get_project',
    description: 'Открыть проект целиком: все этапы, задачи и оплаты с их номерами, история.',
    permission: 'read',
    schema: { type: 'object', required: ['id'], properties: { id: projectId } },
    run: (ctx, a) => getProject(ctx, splitId(a).id),
  },
  {
    name: 'list_tasks',
    description:
      'Незакрытые задачи из всех проектов и задачи без проекта. when: now значит делать сейчас, later значит потом. overdue значит просрочена.',
    permission: 'read',
    schema: {
      type: 'object',
      properties: { projectId: str('Показать задачи только одного проекта') },
    },
    run: (ctx, a) => listTasks(ctx, aiTaskListQuery.parse(a)),
  },
  {
    name: 'create_project',
    description:
      'Создать проект. Либо template (готовые этапы: bot, site, custom) вместе с total, либо свои stages с задачами и оплатами внутри. Если проект этого лида уже идёт, вернётся ошибка: второй не создавайте.',
    permission: 'create',
    schema: {
      type: 'object',
      required: ['name'],
      properties: {
        ...card,
        template: { type: 'string', enum: [...PROJECT_TEMPLATES] },
        total: { ...rubles, description: 'Цена в рублях. Только вместе с template' },
        payPlan: {
          type: 'string',
          enum: ['half', 'full'],
          description:
            'half: половина сразу и половина до запуска, full: всё сразу. Только с template',
        },
        firstPaid: yes('Первая часть уже пришла. Только с template'),
        currentStage: {
          type: 'integer',
          description: 'На каком этапе проект сейчас, с 1. Этапы до него считаются пройденными',
        },
        stages: {
          type: 'array',
          description: 'Свои этапы по порядку вместо template',
          items: {
            type: 'object',
            required: ['title', 'phase'],
            properties: {
              title: str('Название этапа'),
              phase,
              goal: str('Готово, когда ...'),
              tasks: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['title'],
                  properties: { title: str('Что сделать'), who, due, done: yes('Уже сделано') },
                },
              },
              payments: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['title', 'amount'],
                  properties: {
                    title: str('Например: Предоплата'),
                    amount: rubles,
                    paid: yes('Деньги уже пришли'),
                  },
                },
              },
            },
          },
        },
        allowDuplicate: yes('Только если человек подтвердил второй проект'),
      },
    },
    run: (ctx, a) => createProjectAi(ctx, aiProjectCreateSchema.parse(a)),
  },
  {
    name: 'add_task',
    description:
      'Добавить задачу в проект или без проекта. Без stageId задача встаёт на текущий этап.',
    permission: 'create',
    schema: {
      type: 'object',
      required: ['title'],
      properties: { title: str('Что сделать'), projectId, stageId, who, due },
    },
    run: (ctx, a) => addTask(ctx, taskCreateSchema.parse(a)),
  },
  {
    name: 'update_task',
    description:
      'Изменить задачу или отметить её: done true значит сделано или пришло от клиента, false значит снова в работе. Удалить задачу нельзя.',
    permission: 'edit',
    schema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: str('Номер задачи'),
        title: str('Что сделать'),
        who,
        due: str('Срок, ГГГГ-ММ-ДД. Пустая строка убирает срок'),
        stageId,
        done: yes('Сделано'),
      },
    },
    run: (ctx, a) => {
      const { id, rest } = splitId(a);
      return updateTask(ctx, id, taskPatchSchema.parse(rest));
    },
  },
  {
    name: 'update_project',
    description: 'Поправить данные проекта: название, клиент, что делаем, срок, заметка, лид.',
    permission: 'edit',
    schema: { type: 'object', required: ['id'], properties: { id: projectId, ...card } },
    run: (ctx, a) => {
      const { id, rest } = splitId(a);
      return updateProject(ctx, id, projectPatchSchema.parse(rest));
    },
  },
  {
    name: 'move_project_stage',
    description:
      'Этап готов (done true, только текущий этап) или вернуться на пройденный (done false). Незакрытые задачи и оплаты при этом не закрываются сами.',
    permission: 'edit',
    schema: {
      type: 'object',
      required: ['id', 'stageId', 'done'],
      properties: { id: projectId, stageId, done: yes('true: этап готов, false: вернуться') },
    },
    run: (ctx, a) => {
      const { id, rest } = splitId(a);
      return moveProjectStage(ctx, id, aiStageMoveSchema.parse(rest));
    },
  },
  {
    name: 'set_project_stages',
    description:
      'Переименовать, переставить или добавить этапы. Передайте полный список по порядку: прежние этапы с их id, новые без id. Убрать этап нельзя.',
    permission: 'edit',
    schema: {
      type: 'object',
      required: ['id', 'stages'],
      properties: {
        id: projectId,
        stages: {
          type: 'array',
          items: {
            type: 'object',
            required: ['title', 'phase', 'goal'],
            properties: {
              id: stageId,
              title: str('Название этапа'),
              phase,
              goal: str('Готово, когда ... (можно пустую строку)'),
            },
          },
        },
      },
    },
    run: (ctx, a) => {
      const { id, rest } = splitId(a);
      return setProjectStages(ctx, id, stagesSchema.parse(rest).stages);
    },
  },
  {
    name: 'add_payment',
    description: 'Добавить оплату в проект: какая часть, сколько и на каком этапе её ждём.',
    permission: 'edit',
    schema: {
      type: 'object',
      required: ['id', 'title', 'amount'],
      properties: {
        id: projectId,
        title: str('Например: Доработка'),
        amount: rubles,
        stageId,
        paid: yes('Деньги уже пришли'),
      },
    },
    run: (ctx, a) => {
      const { id, rest } = splitId(a);
      return addPayment(ctx, id, paymentCreateSchema.parse(rest));
    },
  },
  {
    name: 'update_payment',
    description:
      'Поправить оплату или отметить, что деньги пришли (paid true). Отмечайте только со слов человека.',
    permission: 'edit',
    schema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: str('Номер оплаты (поле id оплаты из get_project)'),
        title: str('Название'),
        amount: rubles,
        stageId,
        paid: yes('Деньги пришли'),
      },
    },
    run: (ctx, a) => {
      const { id, rest } = splitId(a);
      return updatePayment(ctx, id, paymentPatchSchema.parse(rest));
    },
  },
];
