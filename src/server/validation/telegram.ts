import { z } from 'zod';
import { TELEGRAM } from '../config/telegram';

/** Только те части события Telegram, которыми пользуется бот. Остальное отбрасываем. */
const user = z.object({
  id: z.number().int().positive(),
  is_bot: z.boolean(),
  first_name: z.string(),
  last_name: z.string().optional(),
  username: z.string().optional(),
});
const message = z.object({
  message_id: z.number().int(),
  chat: z.object({ id: z.number().int(), type: z.string() }),
  from: user.optional(),
  text: z.string().optional(),
  contact: z
    .object({
      phone_number: z.string(),
      first_name: z.string(),
      last_name: z.string().optional(),
    })
    .optional(),
});

export const telegramUpdateSchema = z.object({
  update_id: z.number().int(),
  message: message.optional(),
  callback_query: z
    .object({
      id: z.string(),
      from: user,
      data: z.string().optional(),
      message: message.pick({ message_id: true, chat: true }).optional(),
    })
    .optional(),
});
/** Вход в CRM из Telegram. switchUser: человек подтвердил, что меняет вошедшего. */
export const telegramLoginSchema = z
  .object({
    initData: z.string().min(1).max(TELEGRAM.INIT_DATA_MAX),
    switchUser: z.boolean().default(false),
  })
  .strict();
export type TTelegramUpdate = z.infer<typeof telegramUpdateSchema>;
export type TTelegramUser = z.infer<typeof user>;
