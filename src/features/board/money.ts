const THOUSAND = 1_000;
const MILLION = 1_000_000;
const THOUSANDS_GROUP_LENGTH = 3;
const ONE_DECIMAL = 10;
const AMOUNT_RE = /(\d[\d\s\u00a0]*)(?:([.,])(\d+))?\s*(млн|тыс|к|k|м)?/i;

/**
 * Сумма из текста лида: «50 000 ₽», «50к», «1,5 млн», «50.000» дают число в рублях.
 * Берётся первое число в строке. Нет числа: 0.
 */
export function parseAmount(raw: string): number {
  const m = AMOUNT_RE.exec(raw);
  if (!m) return 0;
  let whole = (m[1] ?? '').replace(/[\s\u00a0]/g, '');
  let fraction = m[3];
  // «50.000»: три цифры после точки это тысячи, а не дробь
  if (fraction !== undefined && fraction.length === THOUSANDS_GROUP_LENGTH) {
    whole += fraction;
    fraction = undefined;
  }
  const value = Number(fraction ? `${whole}.${fraction}` : whole);
  const unit = (m[4] ?? '').toLowerCase();
  const factor = unit === 'млн' || unit === 'м' ? MILLION : unit ? THOUSAND : 1;
  return Number.isFinite(value) ? Math.round(value * factor) : 0;
}

/** Короткая сумма для колонок и воронки: «1,5 млн ₽», «450 тыс ₽», «900 ₽». Ноль: пустая строка. */
export function formatMoney(n: number): string {
  if (n <= 0) return '';
  if (n >= MILLION) {
    const mln = Math.round((n / MILLION) * ONE_DECIMAL) / ONE_DECIMAL;
    return `${String(mln).replace('.', ',')} млн ₽`;
  }
  if (n >= THOUSAND) return `${Math.round(n / THOUSAND)} тыс ₽`;
  return `${n} ₽`;
}
