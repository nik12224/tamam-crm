import { z } from 'zod';
import { AI, AI_KINDS, AI_PERMISSIONS } from '../config/ai';
import { LIMITS } from '../config/limits';
import { NEXT_OWNERS, NEXT_TYPES } from '../domain/nextAction';
import { STAGES } from '../domain/stages';
import { hhmm, idSchema, isoDate, text } from './common';
import { leadCreateSchema, link } from './lead';
import { siteCreateSchema } from './site';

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
const aiContact = z
  .object({
    phone: text(LIMITS.SHORT)
      .min(1)
      .refine(
        (v) => /^[\d\s()+-]+$/.test(v) && v.replace(/\D/g, '').length >= AI.PHONE_DIGITS_MIN,
        'Неверный номер',
      ),
    label: text(LIMITS.SHORT),
  })
  .strict();

/** Создание лида нейросетью: source заполняют, когда лид найден поиском, тогда он ждёт проверки человеком. */
export const aiCreateSchema = leadCreateSchema.extend({
  source: text(AI.SOURCE_MAX).optional(),
});
export type TAiCreateInput = z.infer<typeof aiCreateSchema>;

/** Новые права существующего токена. */
export const aiTokenPermissionsSchema = z
  .object({ permissions: z.array(z.enum(AI_PERMISSIONS)).min(1, 'Выберите, что можно делать') })
  .strict();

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
    /** Ссылки добавляются и убираются точечно, чтобы не затереть чужие. */
    addLinks: z.array(link).max(LIMITS.LINKS_COUNT),
    removeLinks: z.array(link).max(LIMITS.LINKS_COUNT),
    /** Дополнительные номера с подписью: директор, менеджер. Номер уже есть, подпись обновится. */
    addContacts: z.array(aiContact).max(AI.CONTACTS_MAX),
    removeContacts: z.array(text(LIMITS.SHORT).min(1)).max(AI.CONTACTS_MAX),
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

/** Сайт, демо или разбор в «Сайты и демо»: те же правила, что и из интерфейса. */
export const aiSiteCreateSchema = siteCreateSchema;
export type TAiSiteInput = z.infer<typeof aiSiteCreateSchema>;

export const aiSiteListQuery = z.object({
  q: z.string().trim().max(AI.SITE_QUERY_MAX).optional(),
  leadId: idSchema.optional(),
});

export type TAiNextInput = z.infer<typeof aiNextSchema>;
export type TAiEditInput = z.infer<typeof aiEditSchema>;
