import { TELEGRAM } from '../config/telegram';
import { HTTP_STATUS } from '../config/http';
import { MS_PER_SECOND } from '../config/time';

export interface IButton {
  text: string;
  callback_data?: string;
  url?: string;
  /** Открыть страницу внутри Telegram. */
  web_app?: { url: string };
}
export interface IScreen {
  text: string;
  buttons?: IButton[][];
}

/** Ошибка Bot API. В тексте только имя метода и ответ Telegram: ключ бота в журнал не попадает. */
export class TelegramError extends Error {
  constructor(
    method: string,
    readonly code: number,
    readonly description: string,
  ) {
    super(`telegram ${method}: ${code} ${description}`);
  }
}

interface IApiResponse {
  ok: boolean;
  result?: unknown;
  error_code?: number;
  description?: string;
  parameters?: { retry_after?: number };
}

const RETRY_MAX_SECONDS = 5;

async function request(token: string, method: string, body: object): Promise<IApiResponse> {
  try {
    const res = await fetch(`${TELEGRAM.API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TELEGRAM.TIMEOUT_MS),
    });
    return (await res.json()) as IApiResponse;
  } catch {
    // в тексте сетевой ошибки может быть адрес с ключом, поэтому её не пробрасываем
    throw new TelegramError(method, 0, 'нет связи');
  }
}

/** Вызов Bot API. На 429 ждём ровно столько, сколько просит Telegram, и повторяем один раз. */
export async function callTelegram<T>(
  token: string,
  method: string,
  body: object = {},
): Promise<T> {
  let r = await request(token, method, body);
  const wait = r.parameters?.retry_after ?? 0;
  if (r.error_code === HTTP_STATUS.TOO_MANY_REQUESTS && wait > 0 && wait <= RETRY_MAX_SECONDS) {
    await new Promise((resolve) => setTimeout(resolve, wait * MS_PER_SECOND));
    r = await request(token, method, body);
  }
  if (!r.ok) throw new TelegramError(method, r.error_code ?? 0, r.description ?? '');
  return r.result as T;
}

/** Текст из базы и от людей: экранируем, чтобы он не сломал разметку. */
export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
