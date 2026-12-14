/**
 * Текущий вход без изменений: cookie tamam_crm = HMAC-SHA256(ключ = пароль, "tamam-crm-session-v1").
 * Серверные сессии (__Host-session, таблица sessions) во 2-й очереди, после запуска React.
 */
export const SESSION_COOKIE = 'tamam_crm';
const MAX_AGE = 60 * 60 * 24 * 30;

export async function sessionToken(password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('tamam-crm-session-v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Сравнение без утечки по времени. */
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

export const loginCookie = (token: string): string =>
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`;
export const logoutCookie = `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
