import { AUTH } from '../config/auth';
import { HEX_RADIX } from '../config/limits';

const hex = (bytes: Uint8Array): string =>
  [...bytes].map((b) => b.toString(HEX_RADIX).padStart(2, '0')).join('');

/** Случайный токен для cookie: его знает только браузер. */
export function newToken(): string {
  return hex(crypto.getRandomValues(new Uint8Array(AUTH.TOKEN_BYTES)));
}

/** Хеш токена: в базе хранится он, а не сам токен. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return hex(new Uint8Array(digest));
}
