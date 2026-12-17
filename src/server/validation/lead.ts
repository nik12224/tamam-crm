import { z } from 'zod';
import { NEXT_OWNERS, NEXT_TYPES } from '../domain/nextAction';
import { STAGES } from '../domain/stages';
import { hhmm, idSchema, isoDate, text } from './common';
import { LIMITS } from '../config/limits';

/** Ссылки лида: опасные схемы (javascript:, data: и т.п.) не принимаем. Остальное оставляем как было в базе. */
export const link = z
  .string()
  .trim()
  .min(1)
  .max(LIMITS.LINK)
  .refine((v) => !/^\s*(javascript|data|vbscript|file|blob):/i.test(v), 'Недопустимая ссылка');

/** Поля лида, которые можно задать через API v2. */
const leadFields = {
  name: text(LIMITS.NAME),
  phone: text(LIMITS.SHORT),
  city: text(LIMITS.SHORT),
  niche: text(LIMITS.SHORT),
  approach: text(LIMITS.LINE),
  tone: text(LIMITS.LINE),
  last: text(LIMITS.LONG),
  decided: text(LIMITS.LINE),
  waits: text(LIMITS.LINE),
  next: text(LIMITS.LINE),
  nextDate: isoDate,
  nextTime: hhmm,
  pains: text(LIMITS.LONG),
  offer: text(LIMITS.MEDIUM),
  amount: text(LIMITS.SHORT),
  links: z.array(link).max(LIMITS.LINKS_COUNT),
  stage: z.enum(STAGES),
  textOnly: z.boolean(),
  /** Ручная метка «жду ответа»: мс или null, чтобы снять. */
  waitingSince: z.number().int().positive().nullable(),
  /** Чей ход: client ставит метку «жду ответа», me снимает. */
  nextActionOwner: z.enum(NEXT_OWNERS),
  nextActionType: z.enum(NEXT_TYPES),
};

/** Человек увидел предупреждение «такой номер уже есть» и всё равно сохраняет. Лид не хранится. */
const allowDuplicate = z.boolean();

export const leadCreateSchema = z
  .object({
    ...leadFields,
    allowDuplicate,
    name: text(LIMITS.NAME).min(1, 'Укажите название или имя'),
  })
  .partial()
  .required({ name: true })
  .strict();

/**
 * Прочие поля клиента (источник, свои поля). Приходят частично: ключи сливаются с тем, что уже есть,
 * значение null удаляет ключ. Имена ключей простые, чтобы не занести служебные (__proto__ и т.п.).
 */
const extraPatch = z
  .record(z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/, 'Недопустимое имя поля'), z.unknown())
  .refine(
    (v) => JSON.stringify(v).length <= LIMITS.EXTRA_JSON,
    'Слишком много данных в дополнительных полях',
  );

export const leadPatchSchema = z
  .object({ ...leadFields, allowDuplicate, extra: extraPatch })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Пустое изменение');

export type TLeadCreateInput = z.infer<typeof leadCreateSchema>;
export type TLeadPatchInput = z.infer<typeof leadPatchSchema>;

const ids = z.array(idSchema).min(1).max(LIMITS.BULK_IDS);

export const bulkSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('stage'), ids, stage: z.enum(STAGES) }).strict(),
  /** «На сегодня»: дату присылает интерфейс, так как «сегодня» зависит от часового пояса Заура. */
  z
    .object({
      action: z.literal('schedule'),
      ids,
      date: isoDate.refine(Boolean, 'Нужна дата'),
      time: hhmm.optional(),
    })
    .strict(),
  z.object({ action: z.literal('delete'), ids }).strict(),
  /** «Проверено»: снимает метку «найдено нейросетью». */
  z.object({ action: z.literal('confirm'), ids }).strict(),
]);
export type TBulkInput = z.infer<typeof bulkSchema>;

export const noteSchema = z.object({ text: text(LIMITS.LONG).min(1, 'Пустая заметка') }).strict();

/**
 * «✓ Готово» в «Следующем шаге»: итог в историю, затем новый шаг, пауза или отказ.
 * Без next и stage шаг просто очищается.
 */
export const completeStepSchema = z
  .object({
    result: text(LIMITS.LINE).min(1, 'Напишите итог'),
    next: z
      .object({
        owner: z.enum(NEXT_OWNERS),
        type: z.enum(NEXT_TYPES),
        text: text(LIMITS.LINE),
        date: isoDate.refine(Boolean, 'Нужна дата'),
        time: hhmm.optional(),
      })
      .strict()
      .optional(),
    stage: z.enum(['pause', 'lost']).optional(),
  })
  .strict();
export type TCompleteStepInput = z.infer<typeof completeStepSchema>;

export const leadListQuery = z.object({
  stage: z.enum(STAGES).optional(),
  q: z.string().trim().max(100).optional(),
});

/** Начало отрезка в миллисекундах: неотрицательное целое. */
export const touchesQuery = z.object({
  from: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});
