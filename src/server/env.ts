import type { IRepositories } from './repositories/types';

/** Привязки Worker из wrangler.jsonc и секреты Cloudflare. */
export interface IEnv {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Пароль входа: только секрет Cloudflare или .dev.vars. */
  CRM_PASSWORD: string;
  /** Часовой пояс для отметок в истории, по умолчанию Asia/Baku. */
  CRM_TZ?: string;
}

export type TAppEnv = {
  Bindings: IEnv;
  Variables: { repos: IRepositories; tz: string };
};
