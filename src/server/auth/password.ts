import { AUTH } from '../config/auth';

/**
 * Пароль хранится как `pbkdf2$sha256$<итерации>$<соль>$<ключ>` (base64url).
 * Число итераций лежит в самом хеше, поэтому его можно менять, не ломая старые пароли.
 * Тот же формат пишет scripts/user.mjs (Node), проверка здесь через WebCrypto.
 */
const PREFIX = 'pbkdf2$sha256$';

/** Base64 кодирует по 4 знака на каждые 3 байта. */
const B64_BLOCK = 4;
const BITS_PER_BYTE = 8;

const toB64 = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromB64 = (s: string): Uint8Array => {
  const pad = '='.repeat((B64_BLOCK - (s.length % B64_BLOCK)) % B64_BLOCK);
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
};

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    AUTH.KEY_BYTES * BITS_PER_BYTE,
  );
  return new Uint8Array(bits);
}

/** Сравнение без утечки по времени. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return r === 0;
}

export async function hashPassword(
  password: string,
  iterations: number = AUTH.PBKDF2_ITERATIONS,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(AUTH.SALT_BYTES));
  const key = await derive(password, salt, iterations);
  return `${PREFIX}${iterations}$${toB64(salt)}$${toB64(key)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored.startsWith(PREFIX)) return false;
  const [iterStr, saltB64, keyB64] = stored.slice(PREFIX.length).split('$');
  const iterations = Number(iterStr);
  if (!Number.isInteger(iterations) || iterations < 1 || !saltB64 || !keyB64) return false;
  try {
    const key = await derive(password, fromB64(saltB64), iterations);
    return sameBytes(key, fromB64(keyB64));
  } catch {
    return false;
  }
}

/** Пустой хеш для «пустой» проверки: время ответа не выдаёт, есть ли такой логин. */
export const DUMMY_HASH = `${PREFIX}${AUTH.PBKDF2_ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;

export type TPasswordError = 'too_short' | 'too_long' | 'same_as_login' | 'too_simple';

/** Правила нового пароля. null: пароль годится. */
export function passwordProblem(password: string, login: string): TPasswordError | null {
  if (password.length < AUTH.PASSWORD_MIN) return 'too_short';
  if (password.length > AUTH.PASSWORD_MAX) return 'too_long';
  if (password.toLowerCase() === login.toLowerCase()) return 'same_as_login';
  if (new Set(password).size < AUTH.PASSWORD_MIN_DISTINCT) return 'too_simple';
  return null;
}
