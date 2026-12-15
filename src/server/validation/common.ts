import type { Context } from 'hono';
import { z } from 'zod';
import { HttpError } from '../lib/http';
import { HTTP_STATUS } from '../config/http';
import { LIMITS } from '../config/limits';

// Сообщения об ошибках полей на русском.
z.config(z.locales.ru());

export const MAX_BODY = LIMITS.BODY;

export const idSchema = z.string().trim().min(1).max(LIMITS.ID);
export const isoDate = z.union([
  z.literal(''),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата в формате ГГГГ-ММ-ДД'),
]);
export const hhmm = z.union([
  z.literal(''),
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Время в формате ЧЧ:ММ'),
]);
export const text = (max: number) => z.string().trim().max(max);

/** Читает JSON-тело и проверяет схемой: 400 плохой JSON, 413 слишком большое, 422 ошибки полей. */
export async function parseBody<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  if (Number(c.req.header('content-length') ?? 0) > MAX_BODY)
    throw new HttpError(HTTP_STATUS.PAYLOAD_TOO_LARGE, 'too_large');
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new HttpError(HTTP_STATUS.BAD_REQUEST, 'bad_json');
  }
  return parseValue(schema, body);
}

export function parseValue<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const r = schema.safeParse(value);
  if (!r.success) {
    const fields = r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'validation', { fields });
  }
  return r.data;
}
