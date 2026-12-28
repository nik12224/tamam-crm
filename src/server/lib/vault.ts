import { HTTP_STATUS } from '../config/http';
import { HttpError } from './http';

/**
 * Шифрование паролей от доступов: AES-256-GCM, ключ в секрете Cloudflare VAULT_KEY (32 байта в base64),
 * в базе только `v1.<iv>.<шифртекст>`. Связка (владелец и запись) входит в проверку подлинности:
 * строку, переложенную в чужую запись, расшифровать не получится.
 */
const VERSION = 'v1';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const ALGORITHM = 'AES-GCM';

const toB64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const fromB64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));

function keyBytes(secret: string | undefined): Uint8Array | null {
  try {
    const raw = fromB64((secret ?? '').trim());
    return raw.length === KEY_BYTES ? raw : null;
  } catch {
    return null;
  }
}

export const isVaultReady = (secret: string | undefined): boolean => keyBytes(secret) !== null;

async function importKey(secret: string | undefined): Promise<CryptoKey> {
  const raw = keyBytes(secret);
  if (!raw) throw new HttpError(HTTP_STATUS.UNAVAILABLE, 'vault_off');
  return crypto.subtle.importKey('raw', raw, ALGORITHM, false, ['encrypt', 'decrypt']);
}

const params = (iv: Uint8Array, binding: string) => ({
  name: ALGORITHM,
  iv,
  additionalData: new TextEncoder().encode(binding),
});

export async function seal(
  secret: string | undefined,
  plain: string,
  binding: string,
): Promise<string> {
  const key = await importKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const data = await crypto.subtle.encrypt(
    params(iv, binding),
    key,
    new TextEncoder().encode(plain),
  );
  return [VERSION, toB64(iv), toB64(new Uint8Array(data))].join('.');
}

export async function unseal(
  secret: string | undefined,
  sealed: string,
  binding: string,
): Promise<string> {
  const key = await importKey(secret);
  const [version, iv = '', data = ''] = sealed.split('.');
  try {
    if (version !== VERSION) throw new Error('version');
    const plain = await crypto.subtle.decrypt(params(fromB64(iv), binding), key, fromB64(data));
    return new TextDecoder().decode(plain);
  } catch {
    // ключ в Cloudflare поменяли или строку в базе испортили
    throw new HttpError(HTTP_STATUS.UNAVAILABLE, 'vault_broken');
  }
}
