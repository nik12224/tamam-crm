export type ErrorStatus = 400 | 401 | 403 | 404 | 405 | 409 | 413 | 422 | 500;

/** Ошибка, которую обработчик ошибок превращает в JSON-ответ { error, details }. */
export class HttpError extends Error {
  constructor(
    readonly status: ErrorStatus,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(code);
  }
}

export const notFound = (): HttpError => new HttpError(404, 'not_found');
