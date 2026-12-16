import { z } from 'zod';
import { DEMO_SLUG, DEMO_SLUG_RE } from '../domain/demoSlug';
import { idSchema } from './common';

/** Слово ссылки: маленькие латинские буквы, цифры и дефис. Заглавные приводим к маленьким. */
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(DEMO_SLUG.MIN, `Не короче ${DEMO_SLUG.MIN} знаков`)
  .max(DEMO_SLUG.MAX, `Не длиннее ${DEMO_SLUG.MAX} знаков`)
  .regex(DEMO_SLUG_RE, 'Только латинские буквы, цифры и дефис');

export const demoLinkCreateSchema = z.object({ siteId: idSchema }).strict();
export const demoLinkPatchSchema = z.object({ slug }).strict();
export const demoOpensQuery = z.object({
  from: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});
