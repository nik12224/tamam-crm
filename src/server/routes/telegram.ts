/**
 * Сюда Telegram присылает сообщения и нажатия кнопок. Входа по cookie нет: запрос настоящий, если в
 * заголовке секрет, который мы задали при включении бота. Секрет выводится из ключа бота.
 */
import { Hono } from 'hono';
import { claimUpdate } from '../auth/telegramStore';
import { hashToken } from '../auth/tokens';
import { HTTP_STATUS } from '../config/http';
import { TELEGRAM } from '../config/telegram';
import type { IEnv } from '../env';
import { DEFAULT_TZ } from '../lib/time';
import { handleUpdate } from '../telegram/bot';
import { MAX_BODY } from '../validation/common';
import { telegramUpdateSchema } from '../validation/telegram';

export const webhookSecret = (token: string): Promise<string> => hashToken(`tg-webhook:${token}`);

/** Мягкий предел на одного человека (у каждого сервера свой счётчик). */
const hits = new Map<number, { from: number; n: number }>();
const HITS_MAX = 5000;
function rateLimited(id: number, now: number): boolean {
  const cur = hits.get(id);
  if (!cur || now - cur.from >= TELEGRAM.RATE_WINDOW_MS) {
    if (hits.size >= HITS_MAX) hits.clear();
    hits.set(id, { from: now, n: 1 });
    return false;
  }
  cur.n += 1;
  return cur.n > TELEGRAM.RATE_PER_MINUTE;
}

export const telegramWebhook = new Hono<{ Bindings: IEnv }>().post('/webhook', async (c) => {
  const token = c.env.TELEGRAM_BOT_TOKEN;
  if (!token) return c.body(null, HTTP_STATUS.NOT_FOUND);
  // сравниваем хеши: по времени ответа секрет не подобрать
  const got = await hashToken(c.req.header(TELEGRAM.SECRET_HEADER) ?? '');
  if (got !== (await hashToken(await webhookSecret(token))))
    return c.body(null, HTTP_STATUS.UNAUTHORIZED);
  if (Number(c.req.header('content-length') ?? 0) > MAX_BODY)
    return c.body(null, HTTP_STATUS.PAYLOAD_TOO_LARGE);

  // дальше всегда 200: иначе Telegram будет присылать то же самое снова и снова
  const parsed = telegramUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ ok: true });
  const update = parsed.data;
  const now = Date.now();
  const from = update.callback_query?.from.id ?? update.message?.from?.id ?? 0;
  if (rateLimited(from, now) || !(await claimUpdate(c.env.DB, update.update_id, now)))
    return c.json({ ok: true });
  try {
    await handleUpdate(
      {
        db: c.env.DB,
        token,
        tz: c.env.CRM_TZ || DEFAULT_TZ,
        origin: new URL(c.req.url).origin,
      },
      update,
    );
  } catch (err) {
    // без текста сообщения и без телефонов: только номер события и причина
    console.error('telegram', update.update_id, err instanceof Error ? err.message : 'error');
  }
  return c.json({ ok: true });
});
