import { LIMITS } from '../../server/config/limits';

/** Ошибка в названии или имени нового лида, пустая строка если всё хорошо. */
export function nameError(raw: string): string {
  const name = raw.trim();
  if (!name) return 'Укажите название или имя';
  if (/\d/.test(name)) return 'В названии не должно быть цифр';
  if (name.length > LIMITS.NAME) return `Не длиннее ${LIMITS.NAME} символов`;
  return '';
}
