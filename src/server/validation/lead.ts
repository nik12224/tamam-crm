import { z } from 'zod';
import { NEXT_OWNERS, NEXT_TYPES } from '../domain/nextAction';
import { STAGES } from '../domain/stages';
import { hhmm, idSchema, isoDate, text } from './common';

const link = z.string().trim().min(1).max(500);

/** Поля лида, которые можно задать через API v2. */
const leadFields = {
  name: text(200),
  phone: text(100),
  city: text(100),
  niche: text(100),
  approach: text(500),
  tone: text(500),
  last: text(5000),
  decided: text(500),
  waits: text(500),
  next: text(500),
  nextDate: isoDate,
  nextTime: hhmm,
  pains: text(5000),
  offer: text(2000),
  amount: text(100),
  links: z.array(link).max(30),
  stage: z.enum(STAGES),
  textOnly: z.boolean(),
  /** Ручная метка «жду ответа»: мс или null, чтобы снять. */
  waitingSince: z.number().int().positive().nullable(),
  /** Чей ход: client ставит метку «жду ответа», me снимает. */
  nextActionOwner: z.enum(NEXT_OWNERS),
  nextActionType: z.enum(NEXT_TYPES),
};

export const leadCreateSchema = z
  .object({ ...leadFields, name: text(200).min(1, 'Укажите название или имя') })
  .partial()
  .required({ name: true })
  .strict();

export const leadPatchSchema = z
  .object(leadFields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Пустое изменение');

export type LeadCreateInput = z.infer<typeof leadCreateSchema>;
export type LeadPatchInput = z.infer<typeof leadPatchSchema>;

const ids = z.array(idSchema).min(1).max(500);

export const bulkSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('stage'), ids, stage: z.enum(STAGES) }).strict(),
  /** «На сегодня»: дату присылает интерфейс, так как «сегодня» зависит от часового пояса Заура. */
  z.object({ action: z.literal('schedule'), ids, date: isoDate.refine(Boolean, 'Нужна дата'), time: hhmm.optional() }).strict(),
  z.object({ action: z.literal('delete'), ids }).strict(),
]);
export type BulkInput = z.infer<typeof bulkSchema>;

export const noteSchema = z.object({ text: text(5000).min(1, 'Пустая заметка') }).strict();

/**
 * «✓ Готово» в «Следующем шаге»: итог в историю, затем новый шаг, пауза или отказ.
 * Без next и stage шаг просто очищается.
 */
export const completeStepSchema = z
  .object({
    result: text(500).min(1, 'Напишите итог'),
    next: z
      .object({
        owner: z.enum(NEXT_OWNERS),
        type: z.enum(NEXT_TYPES),
        text: text(500),
        date: isoDate.refine(Boolean, 'Нужна дата'),
        time: hhmm.optional(),
      })
      .strict()
      .optional(),
    stage: z.enum(['pause', 'lost']).optional(),
  })
  .strict();
export type CompleteStepInput = z.infer<typeof completeStepSchema>;

export const leadListQuery = z.object({
  stage: z.enum(STAGES).optional(),
  q: z.string().trim().max(100).optional(),
});
