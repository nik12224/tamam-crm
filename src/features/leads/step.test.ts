import { describe, expect, it } from 'vitest';
import type { TLeadDto } from '../../shared/api/types';
import {
  agoLabel,
  dueKey,
  dueLabel,
  dueShort,
  initials,
  isOpen,
  silentDays,
  silentLabel,
  stepState,
} from './step';

const NOW = new Date(2026, 11, 15, 14, 5);
const lead = (p: Partial<TLeadDto>): TLeadDto =>
  ({
    stage: 'replied',
    nextDate: '',
    nextTime: '',
    next: '',
    nextActionOwner: 'me',
    nextActionType: 'message',
    waitingSince: null,
    ...p,
  }) as TLeadDto;

describe('stepState', () => {
  it('нет даты: none', () => expect(stepState(lead({}), NOW)).toBe('none'));
  it('прошлая дата: overdue', () =>
    expect(stepState(lead({ nextDate: '2026-12-14' }), NOW)).toBe('overdue'));
  it('сегодня без времени: today', () =>
    expect(stepState(lead({ nextDate: '2026-12-15' }), NOW)).toBe('today'));
  it('сегодня, время ещё не пришло: today', () =>
    expect(stepState(lead({ nextDate: '2026-12-15', nextTime: '18:00' }), NOW)).toBe('today'));
  it('сегодня, время прошло: overdue', () =>
    expect(stepState(lead({ nextDate: '2026-12-15', nextTime: '09:00' }), NOW)).toBe('overdue'));
  it('будущая дата: later', () =>
    expect(stepState(lead({ nextDate: '2026-12-16' }), NOW)).toBe('later'));
});

describe('dueLabel', () => {
  it('просрочено в днях со склонением', () => {
    expect(dueLabel(lead({ nextDate: '2026-12-14' }), NOW)).toBe('просрочено 1 день');
    expect(dueLabel(lead({ nextDate: '2026-12-13' }), NOW)).toBe('просрочено 2 дня');
    expect(dueLabel(lead({ nextDate: '2026-12-10' }), NOW)).toBe('просрочено 5 дней');
  });
  it('просрочено в часах и минутах в тот же день', () => {
    expect(dueLabel(lead({ nextDate: '2026-12-15', nextTime: '09:00' }), NOW)).toBe(
      'просрочено 5 ч',
    );
    expect(dueLabel(lead({ nextDate: '2026-12-15', nextTime: '14:00' }), NOW)).toBe(
      'просрочено 5 мин',
    );
  });
  it('сегодня, завтра и позже', () => {
    expect(dueLabel(lead({ nextDate: '2026-12-15', nextTime: '18:00' }), NOW)).toBe('18:00');
    expect(dueLabel(lead({ nextDate: '2026-12-15' }), NOW)).toBe('сегодня');
    expect(dueLabel(lead({ nextDate: '2026-12-16', nextTime: '10:00' }), NOW)).toBe('завтра 10:00');
    expect(dueLabel(lead({ nextDate: '2026-12-18', nextTime: '10:00' }), NOW)).toBe(
      'пт 18.12, 10:00',
    );
  });
  it('нет шага', () => expect(dueLabel(lead({}), NOW)).toBe('нет шага'));
});

describe('dueShort', () => {
  it('просрочку пишет коротко, без слова «просрочено»', () => {
    expect(dueShort(lead({ nextDate: '2026-12-13' }), NOW)).toBe('2 дн');
    expect(dueShort(lead({ nextDate: '2026-12-15', nextTime: '09:00' }), NOW)).toBe('5 ч');
    expect(dueShort(lead({ nextDate: '2026-12-15', nextTime: '14:00' }), NOW)).toBe('5 мин');
  });
  it('на сегодня только время, без времени пусто', () => {
    expect(dueShort(lead({ nextDate: '2026-12-15', nextTime: '18:00' }), NOW)).toBe('18:00');
    expect(dueShort(lead({ nextDate: '2026-12-15' }), NOW)).toBe('');
  });
  it('позже и без шага как в обычной подписи', () => {
    expect(dueShort(lead({ nextDate: '2026-12-16', nextTime: '10:00' }), NOW)).toBe('завтра 10:00');
    expect(dueShort(lead({}), NOW)).toBe('нет шага');
  });
});

describe('сортировка и состояния', () => {
  it('dueKey: без срока в конец', () => {
    const keys = [
      lead({}),
      lead({ nextDate: '2026-12-16', nextTime: '10:00' }),
      lead({ nextDate: '2026-12-15' }),
    ]
      .map(dueKey)
      .sort();
    expect(keys[0]).toBe('2026-12-15T00:00');
    expect(keys[2]).toBe('9999');
  });
  it('isOpen: пауза и отказ закрыты', () => {
    expect(isOpen(lead({ stage: 'pause' }))).toBe(false);
    expect(isOpen(lead({ stage: 'lost' }))).toBe(false);
    expect(isOpen(lead({ stage: 'new' }))).toBe(true);
  });
});

describe('молчание клиента', () => {
  const now = NOW.getTime();
  it('дни и часы', () => {
    expect(silentDays(lead({ waitingSince: now - 5 * 86_400_000 }), now)).toBe(5);
    expect(silentLabel(lead({ waitingSince: now - 5 * 86_400_000 }), now)).toBe('молчит 5 дн.');
    expect(silentLabel(lead({ waitingSince: now - 7 * 3_600_000 }), now)).toBe('молчит 7 ч');
  });
  it('меньше часа и без метки', () => {
    expect(silentLabel(lead({ waitingSince: now - 10 * 60_000 }), now)).toBe('ждём ответ');
    expect(silentLabel(lead({}), now)).toBe('ждём');
  });
  it('agoLabel', () => {
    expect(agoLabel(now - 1000, now)).toBe('сегодня');
    expect(agoLabel(now - 6 * 86_400_000, now)).toBe('6 дн. назад');
  });
});

describe('initials', () => {
  it('две буквы из названия с кавычками', () => expect(initials('Медресе «Нур»')).toBe('МН'));
  it('одно слово и пустое имя', () => {
    expect(initials('Алиф')).toBe('А');
    expect(initials('')).toBe('?');
    expect(initials('«»')).toBe('?');
  });
});
