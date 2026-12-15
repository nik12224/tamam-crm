import { MIN_PHONE_DIGITS } from '../config/limits';

const PHONE_RE = /\+?\d[\d\s()-]{8,}\d/g;
const WA_RE = /WA\s*(\+?\d[\d\s()-]{8,}\d)/i;

const digits = (p: string): string => p.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7');

export interface IPhoneParts {
  /** Основной номер, только цифры с кодом страны. */
  main: string;
  /** Номер для WhatsApp: им пользуются кнопки «Открыть WA» и «Копировать». */
  wa: string;
}

/** Разбор поля phone старого формата «+7 ... (WA +7 ...)», та же логика, что splitPh в index.html. */
export function splitPhone(raw: string): IPhoneParts {
  const nums = (raw.match(PHONE_RE) ?? []).map(digits).filter((d) => d.length >= MIN_PHONE_DIGITS);
  const m = raw.match(WA_RE);
  let wa = m?.[1] ? digits(m[1]) : '';
  if (!wa) wa = nums.find((d) => !d.startsWith('7800')) ?? '';
  return { main: nums[0] ?? '', wa };
}
