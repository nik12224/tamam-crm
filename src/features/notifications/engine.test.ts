import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../server/domain/userSettings';
import type { TLeadDto } from '../../shared/api/types';
import { buildNotices, digestText } from './engine';

const S = { ...DEFAULT_SETTINGS, digestTime: '09:00' };
const at = (hm: string) => new Date(`2026-12-16T${hm}:00`);

const lead = (id: string, over: Partial<TLeadDto>): TLeadDto =>
  ({
    id,
    name: `Лид ${id}`,
    stage: 'wrote',
    next: '',
    nextDate: '',
    nextTime: '',
    nextActionOwner: 'me',
    nextActionType: 'call',
    ...over,
  }) as TLeadDto;

describe('digestText', () => {
  it('склоняет и пишет про просрочку', () => {
    expect(digestText(5, 2, '09:00')).toBe('Доброе утро. Сегодня 5 дел, 2 просрочено.');
    expect(digestText(1, 0, '09:00')).toBe('Доброе утро. Сегодня 1 дело.');
    expect(digestText(2, 0, '14:00')).toBe('Добрый день. Сегодня 2 дела.');
    expect(digestText(0, 0, '19:00')).toBe('Добрый вечер. На сегодня дел нет.');
  });
});

describe('buildNotices', () => {
  const leads = [
    lead('a', { nextDate: '2026-12-16' }),
    lead('b', { nextDate: '2026-12-15' }),
    lead('c', { nextDate: '2026-12-16', nextTime: '15:00', next: 'обсудить демо' }),
    lead('d', { nextDate: '2026-12-16', nextActionOwner: 'client' }),
    lead('e', { nextDate: '2026-12-16', stage: 'lost' }),
  ];

  it('до часа сводки её нет, после есть и считает только дела этого человека', () => {
    expect(buildNotices(leads, at('08:59'), S).some((n) => n.kind === 'digest')).toBe(false);
    const d = buildNotices(leads, at('09:00'), S).find((n) => n.kind === 'digest');
    expect(d?.id).toBe('digest:2026-12-16');
    expect(d?.text).toBe('Доброе утро. Сегодня 2 дела, 1 просрочено.');
  });

  it('напоминание о шаге появляется за 10 минут и после срока говорит «пора»', () => {
    expect(buildNotices(leads, at('14:49'), S).some((n) => n.kind === 'step')).toBe(false);
    const soon = buildNotices(leads, at('14:50'), S).find((n) => n.kind === 'step');
    expect(soon?.text).toBe('Через 10 минут. Созвон, обсудить демо: Лид c');
    expect(soon?.leadId).toBe('c');
    expect(buildNotices(leads, at('15:05'), S).find((n) => n.kind === 'step')?.text).toMatch(
      /^Пора/,
    );
  });

  it('настройки выключают уведомления и напоминания', () => {
    expect(buildNotices(leads, at('15:00'), { ...S, notify: false })).toEqual([]);
    const noRem = buildNotices(leads, at('15:00'), { ...S, reminders: false });
    expect(noRem.every((n) => n.kind === 'digest')).toBe(true);
  });
});
