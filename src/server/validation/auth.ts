import { z } from 'zod';
import { AUTH } from '../config/auth';

export const loginSchema = z.object({
  login: z.string().trim().min(1).max(AUTH.LOGIN_MAX),
  password: z.string().min(1).max(AUTH.PASSWORD_MAX),
});

export const changePasswordSchema = z.object({
  current: z.string().min(1).max(AUTH.PASSWORD_MAX),
  next: z.string().min(1).max(AUTH.PASSWORD_MAX),
});
