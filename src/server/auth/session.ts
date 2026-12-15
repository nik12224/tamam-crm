import { AUTH } from '../config/auth';
import { MS_PER_SECOND } from '../config/time';

/** Работа с cookie сессии. Сама сессия лежит в базе (auth/store.ts), в cookie только случайный токен. */
const MAX_AGE_S = Math.floor(AUTH.SESSION_ABSOLUTE_MS / MS_PER_SECOND);

/** Сравнение строк без утечки по времени. */
export function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function readCookie(header: string | undefined, name: string): string {
  const m = (header ?? '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m?.[1] ?? '';
}

const ATTRS = 'Path=/; HttpOnly; Secure; SameSite=Lax';
export const sessionCookie = (token: string): string =>
  `${AUTH.COOKIE}=${token}; ${ATTRS}; Max-Age=${MAX_AGE_S}`;
export const clearSessionCookie = `${AUTH.COOKIE}=; ${ATTRS}; Max-Age=0`;
