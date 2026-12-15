import { ApiError } from './errors';
import { HTTP_STATUS } from '../config/http';

let redirecting = false;

/** Нет сессии: один переход на страницу входа, а не по разу на каждый запрос. */
function toLogin(): never {
  if (!redirecting) {
    redirecting = true;
    location.assign('/login.html');
  }
  throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'unauthorized');
}

/** Запрос к своему API: только same-origin, JSON, отмена через AbortSignal. */
export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers:
        init.body === undefined
          ? { Accept: 'application/json' }
          : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: init.body === undefined ? null : JSON.stringify(init.body),
      signal: init.signal ?? null,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'network');
  }
  if (res.status === HTTP_STATUS.UNAUTHORIZED) toLogin();
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (data ?? {}) as { error?: string; details?: unknown; retryAfter?: number };
    // Временный пароль ещё не заменён: страницу перезагружаем, откроется экран «Задайте свой пароль».
    if (res.status === HTTP_STATUS.FORBIDDEN && e.error === 'password_change_required') {
      location.reload();
    }
    throw new ApiError(res.status, e.error ?? '', e.details ?? e.retryAfter);
  }
  return data as T;
}
