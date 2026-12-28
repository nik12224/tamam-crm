import { ApiError } from './errors';
import { HTTP_STATUS } from '../config/http';
import { loginPath } from '../lib/telegram';

let redirecting = false;

/** Нет сессии: один переход на страницу входа, а не по разу на каждый запрос. */
function toLogin(): never {
  if (!redirecting) {
    redirecting = true;
    location.assign(loginPath());
  }
  throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'unauthorized');
}

interface IInit {
  method?: string;
  body?: unknown;
  /** Тело готовым текстом, без JSON: части файлов. */
  text?: string;
  signal?: AbortSignal;
}

/** Запрос к своему API: только same-origin, отмена через AbortSignal, ошибки в ApiError. */
async function send(path: string, init: IInit): Promise<Response> {
  const body = init.text ?? (init.body === undefined ? null : JSON.stringify(init.body));
  const type = init.text === undefined ? 'application/json' : 'text/plain';
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(body === null ? {} : { 'Content-Type': type }) },
      body,
      signal: init.signal ?? null,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'network');
  }
  if (res.status === HTTP_STATUS.UNAUTHORIZED) toLogin();
  if (!res.ok) {
    const data: unknown = await res.json().catch(() => null);
    const e = (data ?? {}) as { error?: string; details?: unknown; retryAfter?: number };
    // Временный пароль ещё не заменён: страницу перезагружаем, откроется экран «Задайте свой пароль».
    if (res.status === HTTP_STATUS.FORBIDDEN && e.error === 'password_change_required') {
      location.reload();
    }
    throw new ApiError(res.status, e.error ?? '', e.details ?? e.retryAfter);
  }
  return res;
}

/** Ответ JSON. */
export const api = async <T>(path: string, init: IInit = {}): Promise<T> =>
  (await (await send(path, init)).json().catch(() => null)) as T;

/** Ответ текстом: часть файла в base64. */
export const apiText = async (path: string, init: IInit = {}): Promise<string> =>
  (await send(path, init)).text();
