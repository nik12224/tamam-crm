/** Кнопка «CRM» рядом с полем ввода в боте: открывает CRM внутри Telegram. */
import { TELEGRAM } from '../config/telegram';
import { callTelegram, TelegramError } from './api';

/** Адрес, который открывает Telegram. С лидом: сразу его карточка. */
export const appUrl = (origin: string, leadId?: string): string =>
  `${origin}${TELEGRAM.APP_PATH}${leadId ? `?lead=${encodeURIComponent(leadId)}` : ''}`;

/** Ставит кнопку этому человеку (url) или возвращает обычную (null). Не вышло: бот работает и без неё. */
export async function setMenu(token: string, chatId: number, url: string | null): Promise<boolean> {
  try {
    await callTelegram(token, 'setChatMenuButton', {
      chat_id: chatId,
      menu_button: url ? { type: 'web_app', text: 'CRM', web_app: { url } } : { type: 'default' },
    });
    return true;
  } catch (err) {
    if (!(err instanceof TelegramError)) throw err;
    console.error(err.message);
    return false;
  }
}
