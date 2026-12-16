import { MIN_PHONE_DIGITS } from '../config/limits';

/**
 * Ключ номера для поиска дубликатов: один и тот же номер в любом написании даёт один ключ.
 * «+7 900 000-00-12», «8 (900) 000-00-12» и «9000000012» совпадают, «+994 50 123 45 67»
 * и «050 123 45 67» тоже. Чистые функции без базы: их же использует интерфейс.
 */
const PHONE_RE = /\+?\d[\d\s()-]{8,}\d/g;

const RU_FULL = 11;
const RU_SHORT = 10;
const RU_MOBILE_FIRST = '9';
const AZ_LOCAL = 10;
/** Бесплатные номера 8-800 общие для многих компаний, дубликатом не считаются. */
const TOLL_FREE = '7800';

/** Ключ одного номера или null, если это не телефон. */
export function phoneKey(raw: string): string | null {
  let d = raw.replace(/\D/g, '');
  if (d.length < MIN_PHONE_DIGITS) return null;
  if (d.length === RU_FULL && d.startsWith('8')) d = `7${d.slice(1)}`;
  else if (d.length === RU_SHORT && d.startsWith(RU_MOBILE_FIRST)) d = `7${d}`;
  else if (d.length === AZ_LOCAL && d.startsWith('0')) d = `994${d.slice(1)}`;
  return d.startsWith(TOLL_FREE) ? null : d;
}

/** Все номера из строки phone («+7 ... (WA +7 ...) директор»), без повторов. */
export function phoneKeys(raw: string): string[] {
  const out = new Set<string>();
  for (const m of raw.match(PHONE_RE) ?? []) {
    const k = phoneKey(m);
    if (k) out.add(k);
  }
  return [...out];
}

/** Ключи лида: поле phone и дополнительные номера из extra.contacts. */
export function leadPhoneKeys(lead: { phone: string; extra: Record<string, unknown> }): string[] {
  const out = new Set(phoneKeys(lead.phone));
  const contacts = lead.extra.contacts;
  if (Array.isArray(contacts)) {
    for (const c of contacts) {
      const p = (c as { phone?: unknown } | null)?.phone;
      const k = typeof p === 'string' ? phoneKey(p) : null;
      if (k) out.add(k);
    }
  }
  return [...out];
}

/** Первый лид из списка, у которого есть хотя бы один из ключей. excludeId: сам лид при правке. */
export function findByKeys<T extends { id: string; phone: string; extra: Record<string, unknown> }>(
  leads: readonly T[],
  keys: readonly string[],
  excludeId?: string,
): T | undefined {
  if (!keys.length) return undefined;
  const want = new Set(keys);
  return leads.find((l) => l.id !== excludeId && leadPhoneKeys(l).some((k) => want.has(k)));
}
