import { describe, expect, it } from 'vitest';
import { historyStamp, shortDate } from './time';

describe('historyStamp', () => {
  it('содержит год: «14.12.2026 23:15»', () => {
    expect(historyStamp('UTC', new Date(Date.UTC(2026, 11, 14, 23, 15)))).toBe('14.12.2026 23:15');
  });
  it('учитывает часовой пояс Баку (UTC+4) и переход на следующий день и год', () => {
    expect(historyStamp('Asia/Baku', new Date(Date.UTC(2026, 11, 31, 21, 30)))).toBe(
      '01.01.2027 01:30',
    );
  });
  it('полночь показывается как 00, а не 24', () => {
    expect(historyStamp('UTC', new Date(Date.UTC(2026, 0, 1, 0, 5)))).toBe('01.01.2026 00:05');
  });
});

describe('shortDate', () => {
  it('2026-12-14 даёт 14.12', () => expect(shortDate('2026-12-14')).toBe('14.12'));
});
