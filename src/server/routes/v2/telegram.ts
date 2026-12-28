/** Подключение Telegram из «Настроек»: состояние, одноразовая ссылка в бота, отключение. */
import { Hono } from 'hono';
import { isOwner } from '../../auth/inviteStore';
import { createLinkCode, linkOfOwner, unlinkTelegram } from '../../auth/telegramStore';
import { HTTP_STATUS } from '../../config/http';
import { TELEGRAM } from '../../config/telegram';
import type { ITelegramState } from '../../domain/telegram';
import type { TAppEnv } from '../../env';
import { HttpError } from '../../lib/http';
import { callTelegram, TelegramError } from '../../telegram/api';
import { setMenu } from '../../telegram/menu';
import { webhookSecret } from '../telegram';

const COMMANDS = [
  { command: 'today', description: 'Дела на сегодня' },
  { command: 'new', description: 'Как добавить лида' },
  { command: 'notify', description: 'Что присылать' },
  { command: 'stop', description: 'Отключить от CRM' },
];

/** Так Telegram отвечает на неверный ключ: 401, а на совсем непохожий 404. */
const BAD_TOKEN: readonly number[] = [HTTP_STATUS.UNAUTHORIZED, HTTP_STATUS.NOT_FOUND];

/** Владелец, подключаясь, заодно включает бота: говорит Telegram, куда присылать сообщения. */
async function turnOn(token: string, url: string): Promise<void> {
  await callTelegram(token, 'setWebhook', {
    url,
    secret_token: await webhookSecret(token),
    allowed_updates: TELEGRAM.UPDATES,
  });
  await callTelegram(token, 'setMyCommands', { commands: COMMANDS });
}

export const telegramV2 = new Hono<TAppEnv>()
  .get('/', async (c) => {
    const link = await linkOfOwner(c.env.DB, c.var.user.id, Date.now());
    const state: ITelegramState = {
      ready: Boolean(c.env.TELEGRAM_BOT_TOKEN),
      link: link && {
        name: link.name,
        username: link.username,
        created: link.created,
        blocked: link.blocked,
      },
    };
    return c.json(state);
  })

  .post('/link', async (c) => {
    const token = c.env.TELEGRAM_BOT_TOKEN;
    if (!token) throw new HttpError(HTTP_STATUS.UNAVAILABLE, 'tg_off');
    const url = `${new URL(c.req.url).origin}${TELEGRAM.WEBHOOK_PATH}`;
    try {
      const me = await callTelegram<{ username: string }>(token, 'getMe');
      if (await isOwner(c.env.DB, c.var.user.id)) await turnOn(token, url);
      else {
        const hook = await callTelegram<{ url: string }>(token, 'getWebhookInfo');
        if (hook.url !== url) throw new HttpError(HTTP_STATUS.UNAVAILABLE, 'tg_off');
      }
      const code = await createLinkCode(c.env.DB, c.var.user.id, Date.now());
      return c.json({ url: `https://t.me/${me.username}?start=${code}` });
    } catch (err) {
      if (!(err instanceof TelegramError)) throw err;
      console.error(err.message);
      throw new HttpError(
        HTTP_STATUS.UNAVAILABLE,
        BAD_TOKEN.includes(err.code) ? 'tg_bad_token' : 'tg_error',
      );
    }
  })

  .delete('/', async (c) => {
    const link = await linkOfOwner(c.env.DB, c.var.user.id, Date.now());
    await unlinkTelegram(c.env.DB, c.var.user.id);
    if (link && c.env.TELEGRAM_BOT_TOKEN)
      await setMenu(c.env.TELEGRAM_BOT_TOKEN, link.tgUserId, null);
    return c.json({ ok: true });
  });
