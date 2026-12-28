import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../server/domain/userSettings';
import type { TLeadDto } from '../../shared/api/types';
import { digestText } from '../../server/domain/notices';
import { buildNotices } from './engine';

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

  it('напоминание о шаге появляется за 10 минут, называет время по часам и после срока говорит «Пора»', () => {
    expect(buildNotices(leads, at('14:49'), S).some((n) => n.kind === 'step')).toBe(false);
    const soon = buildNotices(leads, at('14:50'), S).find((n) => n.kind === 'step');
    expect(soon?.title).toBe('Лид c');
    expect(soon?.text).toBe('Созвон в 15:00: обсудить демо');
    expect(soon?.leadId).toBe('c');
    const late = buildNotices(leads, at('15:05'), S).find((n) => n.kind === 'step');
    expect(late?.text).toBe('Пора. Созвон в 15:00: обсудить демо');
  });

  it('открытие демо: имя отдельно, текст «открыл демо», только за сутки', () => {
    const ev = [
      { id: 1, at: at('14:00').getTime(), leadId: 'c', who: 'Лид c' },
      { id: 2, at: at('14:00').getTime() - 25 * 3_600_000, leadId: null, who: 'Старое' },
    ];
    const n = buildNotices(leads, at('15:00'), S, ev).filter((x) => x.kind === 'demo');
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ id: 'demo:1', title: 'Лид c', text: 'открыл демо', leadId: 'c' });
  });

  it('настройки выключают уведомления и напоминания', () => {
    expect(buildNotices(leads, at('15:00'), { ...S, notify: false })).toEqual([]);
    const noRem = buildNotices(leads, at('15:00'), { ...S, reminders: false });
    expect(noRem.every((n) => n.kind === 'digest')).toBe(true);
  });
});
