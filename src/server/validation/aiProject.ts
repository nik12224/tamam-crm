import { z } from 'zod';
import { AI } from '../config/ai';
import { PROJECT_LIMITS } from '../config/project';
import { PHASES, TASK_SIDES } from '../domain/project';
import { idSchema, isoDate, text } from './common';
import {
  amount,
  cardFields,
  paymentCreateSchema,
  projectCreateSchema,
  stagesSchema,
  taskPatchSchema,
} from './project';

/** Этап с задачами и оплатами: нейросеть заводит проект целиком одним запросом. */
const planStage = z
  .object({
    title: text(PROJECT_LIMITS.TITLE).min(1, 'Назовите этап'),
    phase: z.enum(PHASES),
    goal: text(PROJECT_LIMITS.GOAL).optional(),
    tasks: z
      .array(
        z
          .object({
            title: text(PROJECT_LIMITS.TASK).min(1, 'Напишите, что сделать'),
            who: z.enum(TASK_SIDES).optional(),
            due: isoDate.optional(),
            done: z.boolean().optional(),
          })
          .strict(),
      )
      .max(AI.STAGE_TASKS_MAX)
      .optional(),
    payments: z
      .array(
        z
          .object({
            title: text(PROJECT_LIMITS.TITLE).min(1, 'Назовите оплату'),
            amount: amount.min(1, 'Укажите сумму'),
            paid: z.boolean().optional(),
          })
          .strict(),
      )
      .max(AI.STAGE_PAYMENTS_MAX)
      .optional(),
  })
  .strict();

const { template, total, payPlan, firstPaid } = projectCreateSchema.shape;

export const aiProjectCreateSchema = z
  .object({
    ...cardFields,
    total,
    payPlan,
    firstPaid,
    template: template.optional(),
    stages: z.array(planStage).min(1, 'Нужен хотя бы один этап').max(PROJECT_LIMITS.STAGES),
    /** Номер текущего этапа, с единицы: так его видит человек. */
    currentStage: z.number().int().min(1).max(PROJECT_LIMITS.STAGES),
    allowDuplicate: z.boolean(),
  })
  .partial()
  .required({ name: true })
  .strict()
  .refine((v) => Boolean(v.template) !== Boolean(v.stages), {
    message: 'Передайте что-то одно: template (заготовка) или stages (свои этапы)',
    path: ['stages'],
  })
  .refine(
    (v) =>
      !v.stages || (v.total === undefined && v.payPlan === undefined && v.firstPaid === undefined),
    { message: 'Со своими этапами оплаты указываются внутри этапов: payments', path: ['total'] },
  );
export type TAiProjectCreateInput = z.infer<typeof aiProjectCreateSchema>;

export const aiProjectListQuery = z
  .object({
    q: z.string().trim().max(AI.SITE_QUERY_MAX).optional(),
    leadId: idSchema.optional(),
    status: z.enum(['active', 'done', 'all']).optional(),
  })
  .strict();
export type TAiProjectQuery = z.infer<typeof aiProjectListQuery>;

export const aiTaskListQuery = z.object({ projectId: idSchema.optional() }).strict();

/** done: true закрывает текущий этап, false возвращает на пройденный. */
export const aiStageMoveSchema = z.object({ stageId: idSchema, done: z.boolean() }).strict();

export { paymentCreateSchema, stagesSchema, taskPatchSchema };
