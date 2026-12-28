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

/** Ошибки, у которых есть свой понятный текст, какой бы ни был код ответа. */
const TEXT_BY_CODE: Record<string, string> = {
  duplicate: 'Такой номер уже есть у другого лида.',
  stages_changed: 'Стадии уже поменяли в другом месте.',
  no_stage: 'Такой стадии уже нет. Выбери другую.',
  note_changed: 'Заметку уже изменили в другом месте.',
  vault_off: 'Хранение паролей ещё не включено: нужен ключ шифрования на сервере.',
  vault_broken: 'Пароль не расшифровать: ключ на сервере поменялся. Впиши пароль заново.',
  tg_off: 'Бот ещё не включён: это делает владелец CRM.',
  tg_bad_token: 'Telegram не принял ключ бота. Проверь TELEGRAM_BOT_TOKEN в Cloudflare.',
  tg_error: 'Telegram не ответил. Попробуй ещё раз через минуту.',
  file_too_big: 'Файл больше 10 МБ. Положи его на Google Диск и добавь ссылку.',
  files_full: 'Место под файлы закончилось. Удали лишние или добавь ссылку на Google Диск.',
};

function humanText(status: number, code: string): string {
  const known = TEXT_BY_CODE[code];
  if (known) return known;
  if (status === 0) return 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.';
  if (status === HTTP_STATUS.UNAUTHORIZED) return 'Сессия закончилась, нужно войти снова.';
  if (status === HTTP_STATUS.FORBIDDEN) return 'Нет доступа к этому действию.';
  if (status === HTTP_STATUS.NOT_FOUND) return 'Не нашёл: возможно, запись уже удалена.';
  if (status === HTTP_STATUS.CONFLICT || status === HTTP_STATUS.PRECONDITION_FAILED)
    return 'Запись изменилась на другом устройстве. Обнови и повтори.';
  if (status === HTTP_STATUS.BAD_REQUEST || status === HTTP_STATUS.UNPROCESSABLE_ENTITY)
    return 'Проверь заполнение полей.';
  if (status === HTTP_STATUS.TOO_MANY_REQUESTS) return 'Слишком много запросов, подожди немного.';
  return `Временный сбой сервера (${code || status}). Попробуй ещё раз.`;
}
