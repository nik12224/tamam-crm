import { z } from 'zod';
import { AUTH, LOGIN_PATTERN } from '../config/auth';
import { EMAIL_RE, INSTAGRAM_RE, INVITE, TELEGRAM_RE, WHATSAPP_RE } from '../config/invite';

/** Имя в соцсети: человек может вставить и ссылку, и @имя. Храним только имя. */
const handle = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .max(INVITE.HANDLE_MAX)
    .transform((v) =>
      v
        .replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me|instagram\.com)\//i, '')
        .replace(/^@/, '')
        .replace(/[/?#].*$/, ''),
    )
    .refine((v) => v === '' || pattern.test(v), message)
    .default('');

/** Регистрация по ссылке-приглашению. */
export const registerSchema = z
  .object({
    code: z.string().trim().min(1).max(INVITE.CODE_MAX),
    name: z
      .string()
      .trim()
      .min(INVITE.NAME_MIN, 'Напишите имя')
      .max(INVITE.NAME_MAX, `До ${INVITE.NAME_MAX} знаков`)
      .regex(/^\D+$/, 'Имя без цифр'),
    login: z
      .string()
      .trim()
      .toLowerCase()
      .min(AUTH.LOGIN_MIN, `Логин от ${AUTH.LOGIN_MIN} знаков`)
      .max(AUTH.LOGIN_MAX, `Логин до ${AUTH.LOGIN_MAX} знаков`)
      .regex(LOGIN_PATTERN, 'Логин: латинские буквы, цифры, точка, дефис'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(INVITE.EMAIL_MAX, `До ${INVITE.EMAIL_MAX} знаков`)
      .regex(EMAIL_RE, 'Проверьте почту'),
    password: z.string().min(1).max(AUTH.PASSWORD_MAX),
    telegram: handle(TELEGRAM_RE, 'Проверьте имя в Telegram'),
    instagram: handle(INSTAGRAM_RE, 'Проверьте имя в Instagram'),
    whatsapp: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s()-]/g, ''))
      .refine((v) => v === '' || WHATSAPP_RE.test(v), 'Проверьте номер WhatsApp')
      .default(''),
  })
  .strict();
export type TRegisterInput = z.infer<typeof registerSchema>;

/** Новая ссылка-приглашение: на сколько людей и на сколько дней. */
export const inviteCreateSchema = z
  .object({
    note: z.string().trim().max(INVITE.NOTE_MAX).default(''),
    maxUses: z.number().int('Целое число').min(1, 'От 1').max(INVITE.USES_MAX),
    days: z.number().int('Целое число').min(1, 'От 1').max(INVITE.DAYS_MAX),
  })
  .strict();

export const personDisableSchema = z.object({ disabled: z.boolean() }).strict();
