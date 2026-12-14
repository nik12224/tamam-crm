import type { Repositories } from './repositories/types';

/** Привязки Worker из wrangler.jsonc и секреты Cloudflare. */
export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Пароль входа: только секрет Cloudflare или .dev.vars. */
  CRM_PASSWORD: string;
  /** Часовой пояс для отметок в истории, по умолчанию Asia/Baku. */
  CRM_TZ?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { repos: Repositories; tz: string };
};
