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
  if (status === 401) return 'Сессия закончилась, нужно войти снова.';
  if (status === 403) return 'Нет доступа к этому действию.';
  if (status === 404) return 'Не нашёл: возможно, запись уже удалена.';
  if (status === 409 || status === 412) return 'Запись изменилась на другом устройстве. Обнови и повтори.';
  if (status === 400 || status === 422) return 'Проверь заполнение полей.';
  if (status === 429) return 'Слишком много запросов, подожди немного.';
  return `Временный сбой сервера (${code || status}). Попробуй ещё раз.`;
}
