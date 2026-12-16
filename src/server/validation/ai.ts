import { z } from 'zod';
import { AI, AI_KINDS, AI_PERMISSIONS } from '../config/ai';
import { LIMITS } from '../config/limits';
import { NEXT_OWNERS, NEXT_TYPES } from '../domain/nextAction';
import { STAGES } from '../domain/stages';
import { hhmm, isoDate, text } from './common';

/** Создать токен: название, какая нейросеть, что ей разрешено. */
export const aiTokenCreateSchema = z
  .object({
    name: text(AI.NAME_MAX).min(1, 'Напишите название'),
    kind: z.enum(AI_KINDS),
    permissions: z.array(z.enum(AI_PERMISSIONS)).min(1, 'Выберите, что можно делать'),
  })
  .strict();

export const aiStageSchema = z.object({ stage: z.enum(STAGES) }).strict();

export const aiNoteSchema = z.object({ text: text(LIMITS.LONG).min(1, 'Пустая заметка') }).strict();

/** Предложение или установка следующего шага. */
export const aiNextSchema = z
  .object({
    text: text(LIMITS.LINE).min(1, 'Напишите, что сделать'),
    date: isoDate.optional(),
    time: hhmm.optional(),
    type: z.enum(NEXT_TYPES).optional(),
    owner: z.enum(NEXT_OWNERS).optional(),
  })
  .strict();

/** Поля, которые нейросеть может править. Стадия и шаг меняются отдельными действиями. */
export const aiEditSchema = z
  .object({
    name: text(LIMITS.NAME).min(1),
    phone: text(LIMITS.SHORT),
    city: text(LIMITS.SHORT),
    niche: text(LIMITS.SHORT),
    approach: text(LIMITS.LINE),
    tone: text(LIMITS.LINE),
    last: text(LIMITS.LONG),
    decided: text(LIMITS.LINE),
    waits: text(LIMITS.LINE),
    pains: text(LIMITS.LONG),
    offer: text(LIMITS.MEDIUM),
    amount: text(LIMITS.SHORT),
    allowDuplicate: z.boolean(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Пустое изменение');

export const aiListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  stage: z.enum(STAGES).optional(),
  limit: z.coerce.number().int().min(1).max(AI.LIST_MAX).optional(),
});

export type TAiNextInput = z.infer<typeof aiNextSchema>;
export type TAiEditInput = z.infer<typeof aiEditSchema>;
