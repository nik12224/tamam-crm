import { HTTP_STATUS } from '../config/http';
/** Ошибка API с понятным текстом для человека. Код и детали нужны формам (поля) и логике повторов. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(humanText(status, code));
    this.name = 'ApiError';
  }
}

function humanText(status: number, code: string): string {
  if (status === 0) return 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.';
  if (status === HTTP_STATUS.UNAUTHORIZED) return 'Сессия закончилась, нужно войти снова.';
  if (status === HTTP_STATUS.FORBIDDEN) return 'Нет доступа к этому действию.';
  if (status === HTTP_STATUS.NOT_FOUND) return 'Не нашёл: возможно, запись уже удалена.';
  if (code === 'duplicate') return 'Такой номер уже есть у другого лида.';
  if (status === HTTP_STATUS.CONFLICT || status === HTTP_STATUS.PRECONDITION_FAILED)
    return 'Запись изменилась на другом устройстве. Обнови и повтори.';
  if (status === HTTP_STATUS.BAD_REQUEST || status === HTTP_STATUS.UNPROCESSABLE_ENTITY)
    return 'Проверь заполнение полей.';
  if (status === HTTP_STATUS.TOO_MANY_REQUESTS) return 'Слишком много запросов, подожди немного.';
  return `Временный сбой сервера (${code || status}). Попробуй ещё раз.`;
}
