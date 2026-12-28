import { z } from 'zod';
import { EXTRAS_LIMITS, MAX_FILE_BYTES } from '../config/extras';
import { RENEWAL_PAYERS, RENEWAL_PERIODS } from '../domain/projectExtras';
import { idSchema, isoDate, text } from './common';
import { amount } from './project';

const notEmpty = 'Пустое изменение';
const hasKeys = (v: object) => Object.keys(v).length > 0;
const title = text(EXTRAS_LIMITS.TITLE).min(1, 'Укажите название');
const isHttps = (v: string) => /^https:\/\/[^\s/]+/i.test(v);
const HTTPS_HINT = 'Адрес должен начинаться с https://';
const url = text(EXTRAS_LIMITS.URL).refine((v) => v === '' || isHttps(v), HTTPS_HINT);

const accessFields = {
  title,
  url,
  login: text(EXTRAS_LIMITS.LOGIN),
  // пробелы по краям не режем: они могут быть частью пароля. Пусто: пароль убрать
  password: z.string().max(EXTRAS_LIMITS.PASSWORD),
};
export const accessCreateSchema = z
  .object({ ...accessFields, projectId: idSchema })
  .partial()
  .required({ projectId: true, title: true })
  .strict();
export type TAccessCreateInput = z.infer<typeof accessCreateSchema>;
export const accessPatchSchema = z
  .object(accessFields)
  .partial()
  .strict()
  .refine(hasKeys, notEmpty);
export type TAccessPatchInput = z.infer<typeof accessPatchSchema>;

/** Настоящая дата: 2027-02-31 не пройдёт. */
const realDate = isoDate.refine((v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) && v !== '';
}, 'Укажите дату');

const renewalFields = {
  title,
  due: realDate,
  amount,
  payer: z.enum(RENEWAL_PAYERS),
  period: z.enum(RENEWAL_PERIODS),
  remindDays: z.number().int().min(0).max(EXTRAS_LIMITS.REMIND_DAYS),
  projectId: idSchema.nullable(),
};
export const renewalCreateSchema = z
  .object(renewalFields)
  .partial()
  .required({ title: true, due: true })
  .strict();
export type TRenewalCreateInput = z.infer<typeof renewalCreateSchema>;
export const renewalPatchSchema = z
  .object(renewalFields)
  .partial()
  .strict()
  .refine(hasKeys, notEmpty);
export type TRenewalPatchInput = z.infer<typeof renewalPatchSchema>;

export const linkCreateSchema = z
  .object({
    projectId: idSchema,
    title,
    url: text(EXTRAS_LIMITS.URL).refine(isHttps, HTTPS_HINT),
  })
  .strict();
export type TLinkCreateInput = z.infer<typeof linkCreateSchema>;
/** Начало загрузки файла. Больше предела отвечает 413 сам роут, чтобы текст ошибки был точным. */
export const uploadCreateSchema = z
  .object({
    projectId: idSchema,
    title,
    mime: text(EXTRAS_LIMITS.MIME),
    size: z.number().int().min(1, 'Файл пустой'),
  })
  .strict();
export type TUploadCreateInput = z.infer<typeof uploadCreateSchema>;
export const fileRenameSchema = z.object({ title }).strict();
/** Номер части: их не больше, чем в самом большом файле. */
export const partSchema = z.coerce.number().int().min(0).max(MAX_FILE_BYTES);
