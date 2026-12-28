import { describe, expect, it } from 'vitest';
import type { TLeadDto } from '../../shared/api/types';
import { DEFAULT_FUNNEL } from '../../shared/config/stages';
import { dueBucket, dueColumns, stageColumns } from './columns';

// 15.12.2026, 12:00
const NOW = new Date(2026, 11, 15, 12, 0);

const lead = (over: Partial<TLeadDto>): TLeadDto =>
  ({
    id: 'x',
    name: 'Тест',
    stage: 'new',
    amount: '',
    nextDate: '',
    nextTime: '',
    ...over,
  }) as TLeadDto;

describe('dueBucket', () => {
  it('раскладывает шаги по срокам', () => {
    expect(dueBucket(lead({ nextDate: '2026-12-14' }), NOW)).toBe('overdue');
    expect(dueBucket(lead({ nextDate: '2026-12-15', nextTime: '10:00' }), NOW)).toBe('overdue');
    expect(dueBucket(lead({ nextDate: '2026-12-15', nextTime: '18:00' }), NOW)).toBe('today');
    expect(dueBucket(lead({ nextDate: '2026-12-16' }), NOW)).toBe('tomorrow');
    expect(dueBucket(lead({ nextDate: '2026-12-22' }), NOW)).toBe('week');
    expect(dueBucket(lead({ nextDate: '2026-12-23' }), NOW)).toBe('later');
    expect(dueBucket(lead({ nextDate: '' }), NOW)).toBe('none');
  });
});

describe('dueColumns', () => {
  it('не показывает Паузу и Отказ', () => {
    const cols = dueColumns(
      [lead({ id: 'a', nextDate: '2026-12-16' }), lead({ id: 'b', stage: 'lost' })],
      NOW,
    );
    expect(cols.flatMap((c) => c.leads.map((l) => l.id))).toEqual(['a']);
  });
  it('сортирует срочные выше и считает сумму', () => {
    const cols = dueColumns(
      [
        lead({ id: 'late', nextDate: '2026-12-10', amount: '10 000' }),
        lead({ id: 'early', nextDate: '2026-12-01', amount: '5к' }),
      ],
      NOW,
    );
    const overdue = cols.find((c) => c.id === 'overdue');
    expect(overdue?.leads.map((l) => l.id)).toEqual(['early', 'late']);
    expect(overdue?.sum).toBe(15000);
  });
});

describe('stageColumns', () => {
  it('даёт все 8 стадий по порядку воронки', () => {
    const cols = stageColumns(
      [lead({ id: 'a', stage: 'offer', amount: '1,5 млн' })],
      DEFAULT_FUNNEL,
    );
    expect(cols.map((c) => c.id)).toEqual([
      'new',
      'wrote',
      'replied',
      'diag',
      'offer',
      'paid',
      'pause',
      'lost',
    ]);
    expect(cols.find((c) => c.id === 'offer')?.sum).toBe(1500000);
    expect(cols.find((c) => c.id === 'new')?.leads).toEqual([]);
  });
});
