import { HTTP_STATUS } from '../config/http';
export type TErrorStatus = 400 | 401 | 403 | 404 | 405 | 409 | 413 | 422 | 500 | 503;

/** Ошибка, которую обработчик ошибок превращает в JSON-ответ { error, details }. */
export class HttpError extends Error {
  constructor(
    readonly status: TErrorStatus,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(code);
  }
}

export const notFound = (): HttpError => new HttpError(HTTP_STATUS.NOT_FOUND, 'not_found');
