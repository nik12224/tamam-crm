import type { IUser } from './auth/store';
import type { IRepositories } from './repositories/types';
import type { IAiContext } from './services/aiActions';

/** Привязки Worker из wrangler.jsonc и секреты Cloudflare. */
export interface IEnv {
  DB: D1Database;
  ASSETS: Fetcher;
  /**
   * Пароль первого входа: нужен один раз, пока в базе нет ни одного человека.
   * Тот, кто вводит его с логином, становится первым пользователем и забирает уже существующих лидов.
   */
  CRM_PASSWORD: string;
  /** Ключ шифрования паролей от доступов: 32 байта в base64. Без него пароли сохранить нельзя. */
  VAULT_KEY?: string;
  /** Ключ бота Telegram из @BotFather. Без него бот выключен, остальное работает. */
  TELEGRAM_BOT_TOKEN?: string;
  /** Часовой пояс для отметок в истории, по умолчанию Asia/Baku. */
  CRM_TZ?: string;
}

export type TAppEnv = {
  Bindings: IEnv;
  Variables: {
    repos: IRepositories;
    tz: string;
    /** Вошедший человек: все данные в запросе принадлежат ему. */
    user: IUser;
    /** Идентификатор текущей сессии (хеш токена). */
    sessionId: string;
  };
};

/** Запросы нейросетей: вход по токену, а не по cookie. */
export type TAiEnv = {
  Bindings: IEnv;
  Variables: { ai: IAiContext };
};
