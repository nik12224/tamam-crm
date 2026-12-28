/**
 * Данные, с которыми Telegram открывает CRM внутри себя (initData). Настоящие они, только если подпись
 * сделана ключом нашего бота. Порядок проверки: https://core.telegram.org/bots/webapps
 */
import { sameString } from '../auth/session';
import { HEX_RADIX } from '../config/limits';
import { MS_PER_SECOND } from '../config/time';

export interface IInitData {
  tgUserId: number;
  /** Когда Telegram открыл окно, мс. */
  at: number;
}

const BYTE_HEX = 2;

async function hmac(key: BufferSource, text: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text));
}

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(HEX_RADIX).padStart(BYTE_HEX, '0')).join('');

/** Подпись всех полей, кроме самой hash. */
export async function signInitData(token: string, params: URLSearchParams): Promise<string> {
  const text = [...params]
    .filter(([k]) => k !== 'hash')
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  return hex(await hmac(await hmac(new TextEncoder().encode('WebAppData'), token), text));
}

/** Кто открыл CRM или null, если подпись чужая или данные неполные. Свежесть проверяет вызывающий. */
export async function readInitData(token: string, raw: string): Promise<IInitData | null> {
  const params = new URLSearchParams(raw);
  if (!sameString(params.get('hash') ?? '', await signInitData(token, params))) return null;
  let user: { id?: unknown } | null;
  try {
    user = JSON.parse(params.get('user') ?? '') as { id?: unknown } | null;
  } catch {
    return null;
  }
  const tgUserId = user?.id;
  const at = Number(params.get('auth_date')) * MS_PER_SECOND;
  if (typeof tgUserId !== 'number' || !Number.isSafeInteger(tgUserId) || !(at > 0)) return null;
  return { tgUserId, at };
}
