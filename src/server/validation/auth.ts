import { z } from 'zod';
import { AUTH } from '../config/auth';
import { LIMITS } from '../config/limits';
import { isTimeZone } from '../lib/time';
import {
  CHANNELS,
  LOGO_RE,
  NICHES,
  ONBOARDING_STATES,
  SETTINGS,
  SOUND_KINDS,
} from '../domain/userSettings';

export const loginSchema = z.object({
  login: z.string().trim().min(1).max(AUTH.LOGIN_MAX),
  password: z.string().min(1).max(AUTH.PASSWORD_MAX),
});

export const changePasswordSchema = z.object({
  current: z.string().min(1).max(AUTH.PASSWORD_MAX),
  next: z.string().min(1).max(AUTH.PASSWORD_MAX),
});

const level = z.number().int().min(0).max(SETTINGS.LEVEL_MAX).nullable();

/** Профиль из мастера: тоже приходит частично, сервер сливает его с сохранённым. */
export const profilePatchSchema = z
  .object({
    niche: z.union([z.enum(NICHES), z.literal('')]),
    about: z.string().trim().max(SETTINGS.ABOUT_MAX, `До ${SETTINGS.ABOUT_MAX} знаков`),
    skill: level,
    sales: level,
    channels: z.array(z.enum(CHANNELS)).max(CHANNELS.length),
    onboarding: z.enum(ONBOARDING_STATES),
    tour: z.boolean(),
  })
  .partial()
  .strict();

/** Настройки помощника и уведомлений: приходят частично. */
export const settingsPatchSchema = z
  .object({
    assistantName: z.string().trim().min(1, 'Напишите имя').max(SETTINGS.NAME_MAX),
    notify: z.boolean(),
    digestTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Время в формате ЧЧ:ММ'),
    reminders: z.boolean(),
    tgDigest: z.boolean(),
    tgSteps: z.boolean(),
    tgDemo: z.boolean(),
    tz: z.string().max(SETTINGS.TZ_MAX).refine(isTimeZone, 'Нет такого часового пояса'),
    sound: z.boolean(),
    soundKind: z.enum(SOUND_KINDS),
    touchGoal: z
      .number()
      .int('Целое число')
      .min(1, 'От 1')
      .max(SETTINGS.TOUCH_GOAL_MAX, `До ${SETTINGS.TOUCH_GOAL_MAX}`),
    brandName: z.string().trim().min(1, 'Напишите название').max(SETTINGS.BRAND_MAX),
    /** Пустая строка убирает логотип. */
    brandLogo: z
      .string()
      .max(SETTINGS.LOGO_MAX_CHARS, 'Логотип слишком большой')
      .refine((v) => v === '' || LOGO_RE.test(v), 'Нужна картинка PNG, JPEG или WebP'),
    profile: profilePatchSchema,
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Пустое изменение');
export type TSettingsPatch = z.infer<typeof settingsPatchSchema>;

/** Отметить уведомления прочитанными и (или) показанными. */
export const noticeMarkSchema = z
  .object({
    ids: z.array(z.string().trim().min(1).max(LIMITS.ID)).min(1).max(SETTINGS.NOTICE_BATCH),
    read: z.boolean().optional(),
    popped: z.boolean().optional(),
  })
  .strict()
  .refine((v) => v.read || v.popped, 'Нужно read или popped');
