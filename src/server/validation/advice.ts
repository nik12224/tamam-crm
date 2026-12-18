import { z } from 'zod';
import { ADVICE } from '../config/advice';
import { text } from './common';

export const helperCreateSchema = z
  .object({ name: text(ADVICE.NAME_MAX).min(1, 'Напишите название, например «Ноутбук»') })
  .strict();

/** Ответ помощника: длинный текст режем при сохранении, здесь только защита от мусора. */
export const helperResultSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1, 'Пустой ответ')
      .max(ADVICE.RESULT_MAX * 2),
  })
  .strict();

export const helperErrorSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1)
      .max(ADVICE.ERROR_MAX * 2),
  })
  .strict();
