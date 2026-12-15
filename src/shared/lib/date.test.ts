import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  dayLabel,
  daysBetween,
  dayMonth,
  hhmmOf,
  isoOf,
  longToday,
  parseHistoryStamp,
  plural,
  todayIso,
  weekdayShort,
} from './date';

// 15 декабря 2026, вторник, 14:05 по часам устройства
const NOW = new Date(2026, 11, 15, 14, 5);

describe('даты', () => {
  it('todayIso и hhmmOf', () => {
    expect(todayIso(NOW)).toBe('2026-12-15');
    expect(hhmmOf(NOW)).toBe('14:05');
    expect(isoOf(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('addDaysIso переходит через месяц, год и високосный день', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2026-12-15', -15)).toBe('2026-11-30');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('daysBetween считает сутки, в том числе через смену времени', () => {
    expect(daysBetween('2026-12-13', '2026-12-15')).toBe(2);
    expect(daysBetween('2026-12-15', '2026-12-13')).toBe(-2);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });
  it('подписи', () => {
    expect(weekdayShort('2026-12-15')).toBe('вт');
    expect(dayMonth('2026-12-05')).toBe('05.12');
    expect(longToday(NOW)).toBe('Вторник, 15 декабря');
  });
  it('plural', () => {
    expect(plural(1, 'день', 'дня', 'дней')).toBe('день');
    expect(plural(2, 'день', 'дня', 'дней')).toBe('дня');
    expect(plural(5, 'день', 'дня', 'дней')).toBe('дней');
    expect(plural(11, 'день', 'дня', 'дней')).toBe('дней');
    expect(plural(21, 'день', 'дня', 'дней')).toBe('день');
    expect(plural(112, 'день', 'дня', 'дней')).toBe('дней');
  });
});

describe('parseHistoryStamp', () => {
  it('новая отметка с годом', () => {
    expect(parseHistoryStamp('14.12.2025 23:15', NOW)).toEqual({
      iso: '2025-12-14',
      time: '23:15',
    });
  });
  it('старая отметка без года: текущий год', () => {
    expect(parseHistoryStamp('14.12 23:15', NOW)).toEqual({ iso: '2026-12-14', time: '23:15' });
  });
  it('старая отметка из «будущего» считается прошлогодней', () => {
    expect(parseHistoryStamp('20.12 10:00', NOW)).toEqual({ iso: '2025-12-20', time: '10:00' });
  });
  it('завтрашняя дата допустима из-за часовых поясов', () => {
    expect(parseHistoryStamp('16.12 01:00', NOW)).toEqual({ iso: '2026-12-16', time: '01:00' });
  });
  it('31.12 в январе относится к прошлому году', () => {
    expect(parseHistoryStamp('31.12 22:00', new Date(2027, 0, 2))).toEqual({
      iso: '2026-12-31',
      time: '22:00',
    });
  });
  it('несуществующая дата и мусор дают null', () => {
    expect(parseHistoryStamp('31.02 10:00', NOW)).toBeNull();
    expect(parseHistoryStamp('32.01.2026 10:00', NOW)).toBeNull();
    expect(parseHistoryStamp('вчера', NOW)).toBeNull();
    expect(parseHistoryStamp('', NOW)).toBeNull();
  });
});

describe('dayLabel', () => {
  it('сегодня и вчера', () => {
    expect(dayLabel('2026-12-15', NOW)).toBe('Сегодня');
    expect(dayLabel('2026-12-14', NOW)).toBe('Вчера');
  });
  it('этот год без года, другой год с годом', () => {
    expect(dayLabel('2026-12-12', NOW)).toBe('12 декабря');
    expect(dayLabel('2025-12-12', NOW)).toBe('12 декабря 2025');
  });
  it('запись прошлого года с тем же днём и месяцем не называется «Сегодня»', () => {
    expect(dayLabel('2025-12-15', NOW)).toBe('15 декабря 2025');
  });
});
