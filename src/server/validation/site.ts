import { z } from 'zod';
import { SITE_KINDS } from '../domain/site';
import { idSchema, text } from './common';
import { LIMITS } from '../config/limits';

const siteFields = {
  title: text(LIMITS.TITLE),
  kind: z.enum(SITE_KINDS),
  // адрес: пусто или https (http поднимает клиент); javascript: и подобные не принимаем
  url: text(LIMITS.MEDIUM).refine(
    (v) => v === '' || /^https?:\/\//i.test(v),
    'Адрес должен начинаться с https://',
  ),
  city: text(LIMITS.SHORT),
  niche: text(LIMITS.SHORT),
  note: text(LIMITS.MEDIUM),
  leadId: idSchema.nullable(),
};

export const siteCreateSchema = z
  .object({ ...siteFields, title: text(LIMITS.TITLE).min(1, 'Укажите название') })
  .partial()
  .required({ title: true })
  .strict();

export const sitePatchSchema = z
  .object(siteFields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Пустое изменение');
