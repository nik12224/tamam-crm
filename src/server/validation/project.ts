import { z } from 'zod';
import { PROJECT_LIMITS } from '../config/project';
import { PAY_PLANS, PHASES, TASK_SIDES } from '../domain/project';
import { PROJECT_TEMPLATES } from '../domain/projectTemplates';
import { LIMITS } from '../config/limits';
import { idSchema, isoDate, text } from './common';

export const amount = z.number().int().min(0).max(PROJECT_LIMITS.AMOUNT);
const notEmpty = 'Пустое изменение';
const hasKeys = (v: object) => Object.keys(v).length > 0;

export const cardFields = {
  name: text(PROJECT_LIMITS.TITLE).min(1, 'Укажите название'),
  client: text(PROJECT_LIMITS.CLIENT),
  what: text(PROJECT_LIMITS.TITLE),
  due: isoDate,
  note: text(LIMITS.LONG),
  leadId: idSchema.nullable(),
};

export const projectCreateSchema = z
  .object({
    ...cardFields,
    template: z.enum(PROJECT_TEMPLATES),
    total: amount,
    payPlan: z.enum(PAY_PLANS),
    /** Первая часть уже пришла. */
    firstPaid: z.boolean(),
    /** Номер этапа, на котором проект сейчас: предыдущие считаются пройденными. */
    startAt: z.number().int().min(0).max(PROJECT_LIMITS.STAGES),
  })
  .partial()
  .required({ name: true, template: true })
  .strict();
export type TProjectCreateInput = z.infer<typeof projectCreateSchema>;

export const projectPatchSchema = z.object(cardFields).partial().strict().refine(hasKeys, notEmpty);
export type TProjectPatchInput = z.infer<typeof projectPatchSchema>;

/** Правка из интерфейса: noteWas это заметка, с которой человек начал. На сервере уже другая: 409. */
export const projectCardSchema = z
  .object({ ...cardFields, noteWas: text(LIMITS.LONG) })
  .partial()
  .strict()
  .refine(hasKeys, notEmpty);
export type TProjectCardInput = z.infer<typeof projectCardSchema>;

export const stagesSchema = z
  .object({
    stages: z
      .array(
        z
          .object({
            id: idSchema.optional(),
            title: text(PROJECT_LIMITS.TITLE).min(1, 'Назовите этап'),
            phase: z.enum(PHASES),
            goal: text(PROJECT_LIMITS.GOAL),
          })
          .strict(),
      )
      .min(1, 'Нужен хотя бы один этап')
      .max(PROJECT_LIMITS.STAGES),
  })
  .strict();
export type TStageInput = z.infer<typeof stagesSchema>['stages'][number];

export const stageRefSchema = z.object({ stageId: idSchema }).strict();

const taskFields = {
  title: text(PROJECT_LIMITS.TASK).min(1, 'Напишите, что сделать'),
  who: z.enum(TASK_SIDES),
  due: isoDate,
  stageId: idSchema.nullable(),
};
export const taskCreateSchema = z
  .object({ ...taskFields, projectId: idSchema.nullable() })
  .partial()
  .required({ title: true })
  .strict();
export type TTaskCreateInput = z.infer<typeof taskCreateSchema>;

export const taskPatchSchema = z
  .object({ ...taskFields, done: z.boolean() })
  .partial()
  .strict()
  .refine(hasKeys, notEmpty);
export type TTaskPatchInput = z.infer<typeof taskPatchSchema>;

const paymentFields = {
  title: text(PROJECT_LIMITS.TITLE).min(1, 'Назовите оплату'),
  amount: amount.min(1, 'Укажите сумму'),
  stageId: idSchema.nullable(),
  paid: z.boolean(),
};
export const paymentCreateSchema = z
  .object(paymentFields)
  .partial()
  .required({ title: true, amount: true })
  .strict();
export type TPaymentCreateInput = z.infer<typeof paymentCreateSchema>;
export const paymentPatchSchema = z
  .object(paymentFields)
  .partial()
  .strict()
  .refine(hasKeys, notEmpty);
export type TPaymentPatchInput = z.infer<typeof paymentPatchSchema>;
