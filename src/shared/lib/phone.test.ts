import { describe, expect, it } from 'vitest';
import {
  cleanDigits,
  composePhone,
  countryOf,
  formatPhone,
  isCompletePhone,
  replacePhones,
  waHref,
  waLink,
} from './phone';

describe('formatPhone', () => {
  it('форматирует российский номер', () => {
    expect(formatPhone('79001234567')).toBe('+7 900 123-45-67');
  });
  it('форматирует азербайджанский номер', () => {
    expect(formatPhone('994501234567')).toBe('+994 50 123 45 67');
  });
  it('неполный номер показывает как набран', () => {
    expect(formatPhone('7900')).toBe('+7 900');
    expect(formatPhone('79001')).toBe('+7 900 1');
  });
  it('пустая строка остаётся пустой', () => {
    expect(formatPhone('')).toBe('');
  });
});

describe('cleanDigits', () => {
  it('выбрасывает всё, кроме цифр', () => {
    expect(cleanDigits('+7 (900) 123-45-67', '7')).toBe('79001234567');
    expect(cleanDigits('abc', '7')).toBe('');
  });
  it('ведущая 8 превращается в 7', () => {
    expect(cleanDigits('89001234567', '7')).toBe('79001234567');
  });
  it('добавляет код страны, если его нет', () => {
    expect(cleanDigits('9001234567', '7')).toBe('79001234567');
    expect(cleanDigits('501234567', '994')).toBe('994501234567');
  });
  it('обрезает по длине номера страны', () => {
    expect(cleanDigits('790012345678999', '7')).toHaveLength(11);
    expect(cleanDigits('99450123456789', '994')).toHaveLength(12);
  });
});

describe('isCompletePhone и countryOf', () => {
  it('пустой номер допустим', () => {
    expect(isCompletePhone('')).toBe(true);
  });
  it('проверяет длину по стране', () => {
    expect(isCompletePhone('79001234567')).toBe(true);
    expect(isCompletePhone('7900123')).toBe(false);
    expect(isCompletePhone('994501234567')).toBe(true);
    expect(isCompletePhone('99450123')).toBe(false);
  });
  it('определяет страну по коду', () => {
    expect(countryOf('994501234567')).toBe('994');
    expect(countryOf('79001234567')).toBe('7');
    expect(countryOf('')).toBe('7');
  });
});

describe('composePhone', () => {
  it('один номер', () => {
    expect(composePhone('79001234567', '')).toBe('+7 900 123-45-67');
  });
  it('WhatsApp совпадает с основным: пометка не нужна', () => {
    expect(composePhone('79001234567', '79001234567')).toBe('+7 900 123-45-67');
  });
  it('разные номера дают пометку WA', () => {
    expect(composePhone('79001234567', '79005556677')).toBe(
      '+7 900 123-45-67 (WA +7 900 555-66-77)',
    );
  });
  it('только WhatsApp', () => {
    expect(composePhone('', '79005556677')).toBe('(WA +7 900 555-66-77)');
  });
});

describe('replacePhones', () => {
  it('сохраняет приписку и меняет только номера', () => {
    const raw = '+7 900 111-22-33 (WA +7 900 111-22-44) директор Ахмад, звонить после 18:00';
    expect(replacePhones(raw, '79001112233', '79005556677')).toBe(
      '+7 900 111-22-33 (WA +7 900 555-66-77) директор Ахмад, звонить после 18:00',
    );
  });
  it('второй номер без пометки WA не теряется', () => {
    expect(
      replacePhones('+7 900 111-22-33 запасной +7 900 000-00-01', '79001112233', '79001112233'),
    ).toBe('+7 900 111-22-33 запасной +7 900 000-00-01');
  });
  it('пустое поле заполняется с нуля', () => {
    expect(replacePhones('', '79001112233', '')).toBe('+7 900 111-22-33');
  });
  it('очистка обоих номеров оставляет только приписку', () => {
    expect(replacePhones('+7 900 111-22-33 директор', '', '')).toBe('директор');
  });
});

describe('waHref', () => {
  it('на телефоне всегда wa.me: приложение откроется само', () => {
    expect(waHref('79001234567', 'app', true)).toBe('https://wa.me/79001234567');
    expect(waHref('79001234567', 'web', true)).toBe('https://wa.me/79001234567');
  });
  it('на компьютере приложение открывается по протоколу, без страницы-вопроса', () => {
    expect(waHref('79001234567', 'app', false)).toBe('whatsapp://send?phone=79001234567');
  });
  it('на компьютере веб-версия сразу открывает чат', () => {
    expect(waHref('79001234567', 'web', false)).toBe(
      'https://web.whatsapp.com/send?phone=79001234567',
    );
  });
});

describe('waLink', () => {
  it('ссылка только по цифрам номера', () => {
    expect(waLink('79001234567')).toBe('https://wa.me/79001234567');
  });
});
