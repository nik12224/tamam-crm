import { describe, expect, it } from 'vitest';
import { nextWeekday } from '../lib/time';
import { nicePhone, parseLead, parseStep } from './leadText';
import { findWhen } from './when';

/** Понедельник, 28 декабря 2026, 14:00. */
const CLOCK = { today: '2026-12-28', time: '14:00' };
const NONE = { cities: new Set<string>(), niches: new Set<string>() };
const when = (t: string) => {
  const w = findWhen(t, CLOCK);
  return [w.date, w.time].join(' ').trim();
};
const lead = (t: string, known = NONE) => parseLead(t, CLOCK, known);

describe('дата и время из текста', () => {
  it.each([
    ['завтра в 12', '2026-12-29 12:00'],
    ['на послезавтра', '2026-12-30'],
    ['в пятницу в 15:30', '2027-01-01 15:30'],
    ['в понедельник', '2027-01-04'],
    ['через неделю', '2027-01-04'],
    ['через 3 дня', '2026-12-31'],
    ['через месяц', '2027-01-27'],
    ['15 января', '2027-01-15'],
    ['05.01 в 9:30', '2027-01-05 09:30'],
    ['30.12', '2026-12-30'],
    ['12.01.2028', '2028-01-12'],
    ['завтра в 3', '2026-12-29 15:00'],
    ['завтра в 9 утра', '2026-12-29 09:00'],
    ['завтра в 7 вечера', '2026-12-29 19:00'],
    ['в 18', '2026-12-28 18:00'],
    ['в 11', '2026-12-29 11:00'],
    ['завтра в 12.30', '2026-12-29 12:30'],
    ['31.02', ''],
    ['Кафе Пятница', ''],
    ['', ''],
  ])('%s', (text, expected) => expect(when(text)).toBe(expected));

  it('тот же день недели это через неделю', () => {
    expect(nextWeekday('2026-12-28', 1)).toBe('2027-01-04');
    expect(nextWeekday('2026-12-28', 0)).toBe('2027-01-03');
    expect(nextWeekday('2026-12-28', 2)).toBe('2026-12-29');
  });
});

describe('шаг своими словами', () => {
  it.each([
    ['Отправить КП в пятницу в 15', 'me', 'message', 'Отправить КП', '2027-01-01', '15:00'],
    ['позвонить завтра', 'me', 'call', '', '2026-12-29', ''],
    ['созвон завтра, обсудить цену', 'me', 'call', 'Созвон, обсудить цену', '2026-12-29', ''],
    ['скинуть демо', 'me', 'demo', 'Скинуть демо', '', ''],
    ['жду ответ до пятницы', 'client', 'followup', 'Ответ', '2027-01-01', ''],
    ['встретиться 5 января', 'me', 'meeting', '', '2027-01-05', ''],
    [
      'напомнить про оплату через 2 дня',
      'me',
      'followup',
      'Напомнить про оплату',
      '2026-12-30',
      '',
    ],
  ])('%s', (text, owner, type, body, date, time) =>
    expect(parseStep(text, CLOCK)).toEqual({ owner, type, text: body, date, time }),
  );
});

describe('лид из сообщения', () => {
  it('обычная строка через запятые', () => {
    expect(lead('Кофейня Зерно, Марина, +7 900 000-00-12, звонить завтра в 12')).toMatchObject({
      name: 'Кофейня Зерно',
      phone: '+7 900 000-00-12',
      note: 'Марина',
      step: { type: 'call', text: '', date: '2026-12-29', time: '12:00' },
    });
  });

  it('без запятых: шаг отделяется от названия по действию', () => {
    expect(lead('кофейня Зерно надо написать завтра')).toMatchObject({
      name: 'Кофейня Зерно',
      note: '',
      step: { type: 'message', date: '2026-12-29' },
    });
  });

  it('столбиком, два номера, ссылка, город и ниша', () => {
    const known = { cities: new Set(['казань']), niches: new Set(['барбершоп']) };
    expect(
      lead(
        'Барбер Хасан\n89000000012\n8 900 000 00 13\ninstagram.com/hasan.barber\nКазань\nбарбершоп\nхочет сайт',
        known,
      ),
    ).toMatchObject({
      name: 'Барбер Хасан',
      phone: '+7 900 000-00-12',
      morePhones: ['+7 900 000-00-13'],
      links: ['instagram.com/hasan.barber'],
      city: 'Казань',
      niche: 'барбершоп',
      note: 'хочет сайт',
      step: null,
    });
  });

  it('команда в начале и подписанные поля', () => {
    expect(lead('Добавь лида: Дом ворот, г. Самара, ниша ворота')).toMatchObject({
      name: 'Дом ворот',
      city: 'Самара',
      niche: 'ворота',
    });
  });

  it('номера разных стран и число рядом с номером', () => {
    expect(nicePhone('+994 50 123 45 67')).toBe('+994 50 123 45 67');
    expect(nicePhone('050 123 45 67')).toBe('+994 50 123 45 67');
    expect(nicePhone('9000000012')).toBe('+7 900 000-00-12');
    expect(nicePhone('+44 20 7946 0000')).toBe('+442079460000');
    expect(lead('Салон, 89000000012 2 филиала')).toMatchObject({
      phone: '+7 900 000-00-12',
      note: '2 филиала',
    });
  });

  it('название с цифрами и точкой не ломается, почта не считается ссылкой', () => {
    expect(lead('Клиника 32 Зуба')).toMatchObject({ name: 'Клиника 32 Зуба', step: null });
    expect(lead('Анна, anna@mail.ru')).toMatchObject({ links: [], note: 'anna@mail.ru' });
  });

  it('нет названия: имя пустое, остальное на месте', () => {
    expect(lead('позвонить Марине завтра, 89000000012')).toMatchObject({
      name: '',
      phone: '+7 900 000-00-12',
      step: { type: 'call', text: 'Позвонить Марине' },
    });
    expect(lead('!!! 😀')).toMatchObject({ name: '', phone: '', step: null });
  });
});
