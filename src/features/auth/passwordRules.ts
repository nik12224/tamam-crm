import { AUTH } from '../../server/config/auth';

/** Что не так с новым паролем, по-русски. Пустая строка: годится. Сервер проверяет заново. */
export function passwordIssue(password: string, login: string): string {
  if (password.length < AUTH.PASSWORD_MIN) return `Пароль короче ${AUTH.PASSWORD_MIN} знаков.`;
  if (password.length > AUTH.PASSWORD_MAX) return `Пароль длиннее ${AUTH.PASSWORD_MAX} знаков.`;
  if (password.toLowerCase() === login.toLowerCase())
    return 'Пароль не должен совпадать с логином.';
  if (new Set(password).size < AUTH.PASSWORD_MIN_DISTINCT)
    return 'Пароль слишком простой, добавьте разные знаки.';
  return '';
}

/** Текст ошибки сервера при смене пароля (код из `details` у `weak_password`). */
export function weakPasswordText(details: unknown): string {
  if (details === 'too_short') return `Пароль короче ${AUTH.PASSWORD_MIN} знаков.`;
  if (details === 'too_long') return `Пароль длиннее ${AUTH.PASSWORD_MAX} знаков.`;
  if (details === 'same_as_login') return 'Пароль не должен совпадать с логином.';
  if (details === 'same_as_old') return 'Новый пароль должен отличаться от текущего.';
  return 'Пароль слишком простой, добавьте разные знаки.';
}
