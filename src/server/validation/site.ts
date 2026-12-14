import { z } from 'zod';
import { SITE_KINDS } from '../domain/site';
import { idSchema, text } from './common';

const siteFields = {
  title: text(300),
  kind: z.enum(SITE_KINDS),
  url: text(2000),
  city: text(100),
  niche: text(100),
  note: text(2000),
  leadId: idSchema.nullable(),
};

export const siteCreateSchema = z
  .object({ ...siteFields, title: text(300).min(1, 'Укажите название') })
  .partial()
  .required({ title: true })
  .strict();

export const sitePatchSchema = z
  .object(siteFields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Пустое изменение');
