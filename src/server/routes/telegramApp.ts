/**
 * Вход в CRM из Telegram: без пароля, по подписи Telegram и привязке из «Настроек».
 * Подпись действует несколько минут, дальше живёт обычная сессия CRM.
 */
import { Hono } from 'hono';
import { readCookie, sessionCookie } from '../auth/session';
import { createSession, findSession, purgeDeadSessions } from '../auth/store';
import { findLink } from '../auth/telegramStore';
import { AUTH } from '../config/auth';
import { HTTP_STATUS } from '../config/http';
import { TELEGRAM } from '../config/telegram';
import type { TAppEnv } from '../env';
import { HttpError } from '../lib/http';
import { readInitData } from '../telegram/initData';
import { parseBody } from '../validation/common';
import { telegramLoginSchema } from '../validation/telegram';

export const telegramApp = new Hono<TAppEnv>().post('/login', async (c) => {
  const token = c.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new HttpError(HTTP_STATUS.UNAVAILABLE, 'tg_off');
  const body = await parseBody(c, telegramLoginSchema);
  const db = c.env.DB;
  const now = Date.now();

  const data = await readInitData(token, body.initData);
  if (!data) throw new HttpError(HTTP_STATUS.UNAUTHORIZED, 'tg_invalid');
  const link = await findLink(db, data.tgUserId, now);
  if (!link) throw new HttpError(HTTP_STATUS.FORBIDDEN, 'tg_not_linked');

  // Уже вошёл этот же человек: новую сессию на каждое открытие не плодим.
  const session = await findSession(db, readCookie(c.req.header('Cookie'), AUTH.COOKIE), now);
  if (session?.user.id === link.ownerId) return c.json({ ok: true });

  if (Math.abs(now - data.at) > TELEGRAM.INIT_DATA_MS)
    throw new HttpError(HTTP_STATUS.UNAUTHORIZED, 'tg_expired');
  // Здесь вошёл другой человек. Молча не меняем: чужая ссылка могла бы подсунуть чужую CRM.
  if (session && !body.switchUser)
    throw new HttpError(HTTP_STATUS.CONFLICT, 'tg_other_user', {
      current: session.user.login,
      next: link.login,
    });

  await purgeDeadSessions(db, now);
  c.header('Set-Cookie', sessionCookie(await createSession(db, link.ownerId, AUTH.TG_DEVICE, now)));
  return c.json({ ok: true });
});
