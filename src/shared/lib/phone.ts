/** Телефоны хранятся одной строкой «+7 900 000-00-12 (WA +7 ...)». Здесь разбор и сборка для формы. */

export type TCountry = '7' | '994';

/** Сколько цифр в номере целиком (код страны и национальная часть). */
export const PHONE_LENGTH: Record<TCountry, number> = { '7': 11, '994': 12 };

export const countryOf = (digits: string): TCountry => (digits.startsWith('994') ? '994' : '7');

/** Длина кода страны в цифрах. */
export const COUNTRY_CODE_LENGTH: Record<TCountry, number> = { '7': 1, '994': 3 };

/** Размеры групп цифр национальной части: «900 123-45-67» и «50 123 45 67». */
// eslint-disable-next-line @typescript-eslint/no-magic-numbers -- размеры групп цифр
const RU_GROUPS = [3, 3, 2, 2] as const;
// eslint-disable-next-line @typescript-eslint/no-magic-numbers -- размеры групп цифр
const AZ_GROUPS = [2, 3, 2, 2] as const;

/** Режет строку на группы заданной длины, пустые хвосты отбрасывает. */
function splitGroups(digits: string, sizes: readonly number[]): string[] {
  const out: string[] = [];
  let at = 0;
  for (const size of sizes) {
    out.push(digits.slice(at, at + size));
    at += size;
  }
  return out.filter(Boolean);
}

/** «+7 900 000-00-12», «+994 50 123 45 67». Неполный номер показываем как набран. */
export function formatPhone(digits: string): string {
  if (!digits) return '';
  if (digits.startsWith('994')) {
    const rest = digits.slice(COUNTRY_CODE_LENGTH['994']);
    return `+994${splitGroups(rest, AZ_GROUPS)
      .map((g) => ` ${g}`)
      .join('')}`;
  }
  const full = digits.startsWith('7') ? digits : `7${digits}`;
  const rest = full.slice(COUNTRY_CODE_LENGTH['7']);
  const [a = '', b = '', c = '', d = ''] = splitGroups(rest, RU_GROUPS);
  const head = [a, b].filter(Boolean).join(' ');
  const tail = [c, d].filter(Boolean).join('-');
  const headLength = (RU_GROUPS[0] ?? 0) + (RU_GROUPS[1] ?? 0);
  return `+7${head ? ` ${head}` : ''}${tail ? `${rest.length > headLength ? '-' : ' '}${tail}` : ''}`;
}

/** Только цифры, не длиннее номера выбранной страны. Ведущая 8 превращается в 7. */
export function cleanDigits(input: string, country: TCountry): string {
  let d = input.replace(/\D/g, '');
  if (country === '7') {
    if (d.startsWith('8')) d = `7${d.slice(1)}`;
    if (!d.startsWith('7') && d) d = `7${d}`;
  } else if (!d.startsWith('994') && d) {
    d = `994${d}`;
  }
  return d.slice(0, PHONE_LENGTH[country]);
}

/** Полный номер своей страны. Пустой тоже допустим (поле необязательное). */
export const isCompletePhone = (digits: string): boolean =>
  digits === '' || digits.length === PHONE_LENGTH[countryOf(digits)];

/** Собирает поле phone: основной номер и, если он другой, номер для WhatsApp. */
export function composePhone(main: string, wa: string): string {
  const m = formatPhone(main);
  const w = formatPhone(wa);
  if (!w || w === m) return m;
  return m ? `${m} (WA ${w})` : `(WA ${w})`;
}

const NUMBER_RE = /\+?\d[\d\s()-]{8,}\d/g;
const WA_GROUP_RE = /\(?\s*WA\s*\+?\d[\d\s()-]{8,}\d\s*\)?/gi;

/**
 * Меняет в исходной строке только основной номер и номер WhatsApp.
 * Остальной текст («директор Ахмад, после 18:00», третий номер) остаётся как был.
 */
export function replacePhones(raw: string, main: string, wa: string): string {
  let skipped = false;
  const rest = raw
    .replace(WA_GROUP_RE, ' ')
    .replace(NUMBER_RE, (m) => {
      if (skipped) return m;
      skipped = true;
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return [composePhone(main, wa), rest].filter(Boolean).join(' ');
}

export const waLink = (wa: string): string => `https://wa.me/${wa}`;

export type TWaMode = 'app' | 'web';

/**
 * Куда вести кнопку WhatsApp. На телефоне wa.me сразу открывает приложение. На компьютере wa.me
 * показывает страницу «открыть приложение или веб», поэтому ведём напрямую: в настольное приложение
 * (протокол whatsapp://) или в веб-версию с уже открытым чатом.
 */
export function waHref(wa: string, mode: TWaMode, touch: boolean): string {
  if (touch) return waLink(wa);
  return mode === 'web'
    ? `https://web.whatsapp.com/send?phone=${wa}`
    : `whatsapp://send?phone=${wa}`;
}
