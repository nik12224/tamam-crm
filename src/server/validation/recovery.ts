import { z } from 'zod';
import { AUTH } from '../config/auth';
import { RECOVERY } from '../config/recovery';

const password = z.string().min(1).max(AUTH.PASSWORD_MAX);

/** «Забыли пароль»: логин, код восстановления и новый пароль. */
export const recoverSchema = z
  .object({
    login: z.string().trim().toLowerCase().min(1).max(AUTH.LOGIN_MAX),
    code: z.string().trim().min(1).max(RECOVERY.CODE_INPUT_MAX),
    password,
  })
  .strict();

/** Новый пароль по одноразовой ссылке от владельца CRM. */
export const resetSchema = z
  .object({ token: z.string().trim().min(1).max(RECOVERY.RESET_TOKEN_MAX), password })
  .strict();

/** Новый код восстановления из «Профиля»: только с текущим паролем. */
export const recoveryCreateSchema = z.object({ current: password }).strict();
