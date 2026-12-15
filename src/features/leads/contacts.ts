import type { TLeadDto } from '../../shared/api/types';
import { replacePhones } from '../../shared/lib/phone';

/** Дополнительный номер лида: директор, менеджер, прежний основной. Хранится в extra.contacts. */
export interface IContact {
  phone: string;
  label: string;
}

export const CONTACTS_MAX = 10;
export const CONTACT_LABEL_MAX = 40;
export const FORMER_MAIN_LABEL = 'Прежний основной';

/** Что отправить в PATCH: поле phone и список контактов. */
export interface IContactsPatch {
  phone: string;
  extra: { contacts: IContact[] };
}

const digits = (v: unknown): string => (typeof v === 'string' ? v.replace(/\D/g, '') : '');

/** Список контактов из extra, без мусора: только номер из цифр и подпись строкой. */
export function contactsOf(lead: TLeadDto): IContact[] {
  const raw = lead.extra.contacts;
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: IContact[] = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const phone = digits((x as IContact).phone);
    const label = (x as IContact).label;
    if (!phone || seen.has(phone) || typeof label !== 'string') continue;
    seen.add(phone);
    out.push({ phone, label });
  }
  return out;
}

const upsert = (list: IContact[], phone: string, label: string): IContact[] =>
  list.some((c) => c.phone === phone)
    ? list.map((c) => (c.phone === phone && label ? { ...c, label } : c))
    : [...list, { phone, label }];

const patchOf = (
  lead: TLeadDto,
  main: string,
  wa: string,
  contacts: IContact[],
): IContactsPatch => ({
  phone: replacePhones(lead.phone, main, wa || main),
  extra: { contacts },
});

/**
 * Сделать номер основным. Прежний основной не теряется, а уходит в список. Если WhatsApp был на
 * том же номере (или не задан), он переезжает вместе с основным, иначе остаётся как был.
 */
export function makeMain(lead: TLeadDto, phone: string): IContactsPatch {
  const { main, wa } = lead.phones;
  let contacts = contactsOf(lead);
  if (main && main !== phone) contacts = upsert(contacts, main, FORMER_MAIN_LABEL);
  const nextWa = !wa || wa === main ? phone : wa;
  return patchOf(lead, phone, nextWa, contacts);
}

/** Сделать номер тем, куда пишем в WhatsApp. Основной не меняется. */
export function makeWa(lead: TLeadDto, phone: string): IContactsPatch {
  const { main } = lead.phones;
  return patchOf(lead, main || phone, phone, contactsOf(lead));
}

/** Добавить номер с подписью. Тот же номер повторно только обновляет подпись. */
export function addContact(lead: TLeadDto, phone: string, label: string): IContactsPatch | null {
  const list = contactsOf(lead);
  const exists = list.some((c) => c.phone === phone);
  if (!exists && list.length >= CONTACTS_MAX) return null;
  const { main, wa } = lead.phones;
  return patchOf(lead, main, wa, upsert(list, phone, label.trim().slice(0, CONTACT_LABEL_MAX)));
}

/** Убрать номер из списка. Основной и WhatsApp убрать нельзя: сначала назначьте другой. */
export function removeContact(lead: TLeadDto, phone: string): IContactsPatch | null {
  const { main, wa } = lead.phones;
  if (phone === main || phone === wa) return null;
  const { phone: raw } = patchOf(lead, main, wa, []);
  return { phone: raw, extra: { contacts: contactsOf(lead).filter((c) => c.phone !== phone) } };
}

/** Номера для показа в списке: всё, кроме основного и WhatsApp, и сами они с подписями. */
export interface IContactRow extends IContact {
  isMain: boolean;
  isWa: boolean;
}

export function contactRows(lead: TLeadDto): IContactRow[] {
  const { main, wa } = lead.phones;
  const list = contactsOf(lead);
  const label = (p: string) => list.find((c) => c.phone === p)?.label ?? '';
  const phones = [main, wa, ...list.map((c) => c.phone)].filter(Boolean);
  return [...new Set(phones)].map((p) => ({
    phone: p,
    label: label(p),
    isMain: p === main,
    isWa: p === wa,
  }));
}
