import { describe, expect, it } from 'vitest';
import type { IRenewal } from '../../server/domain/projectExtras';
import { EXTRAS_LIMITS } from '../../server/config/extras';
import { fitName, sizeLabel } from './fileTransfer';
import { isRenewalDue, renewalGroups, renewalLine, renewalPill, renewalRows } from './renewals';

const TODAY = '2026-12-28';
const make = (due: string, over: Partial<IRenewal> = {}): IRenewal => ({
  id: due,
  projectId: null,
  title: 'Домен',
  due,
  amount: 1500,
  payer: 'client',
  period: 'year',
  remindDays: 7,
  created: 1,
  ...over,
});

describe('продления', () => {
  it('напоминание начинается за выбранные дни и не гаснет после срока', () => {
    expect(isRenewalDue(make('2027-01-05'), TODAY)).toBe(false);
    expect(isRenewalDue(make('2027-01-04'), TODAY)).toBe(true);
    expect(isRenewalDue(make('2027-01-05', { remindDays: 14 }), TODAY)).toBe(true);
    expect(isRenewalDue(make('2026-11-01'), TODAY)).toBe(true);
  });

  it('подписи срока', () => {
    const pill = (due: string) => renewalPill(make(due), TODAY);
    expect(pill('2026-12-25')).toEqual({ text: 'прошло 3 дня', tone: 'red' });
    expect(pill('2026-12-28')).toEqual({ text: 'сегодня', tone: 'red' });
    expect(pill('2026-12-29')).toEqual({ text: 'завтра', tone: 'amber' });
    expect(pill('2027-01-08')).toEqual({ text: 'через 11 дней', tone: 'plain' });
    expect(renewalLine(make('2027-01-05'), TODAY)).toBe(
      'До 5 января 2027 · 1\u00a0500\u00a0₽ в год · платит клиент',
    );
    expect(renewalLine(make('2026-12-31', { amount: 0, payer: 'me' }), TODAY)).toBe(
      'До 31 декабря · плачу я',
    );
  });

  it('группы общего списка: каждое продление ровно в одной', () => {
    const dues = ['2027-01-04', '2026-12-27', '2027-01-05', '2027-01-27', '2027-01-28'];
    const groups = renewalGroups(
      renewalRows(
        dues.map((d) => make(d)),
        [],
      ),
      TODAY,
    );
    expect(groups.map((g) => [g.title, g.rows.map((r) => r.renewal.due)])).toEqual([
      ['Срок прошёл', ['2026-12-27']],
      ['На этой неделе', ['2027-01-04']],
      ['В течение месяца', ['2027-01-05', '2027-01-27']],
      ['Позже', ['2027-01-28']],
    ]);
  });
});

describe('файлы', () => {
  it('длинное имя режется, расширение остаётся', () => {
    const name = fitName(`${'я'.repeat(300)}.pdf`);
    expect(name).toHaveLength(EXTRAS_LIMITS.TITLE);
    expect(name.endsWith('.pdf')).toBe(true);
    expect(fitName('Договор.pdf')).toBe('Договор.pdf');
  });
  it('размер словами', () => {
    expect([sizeLabel(10), sizeLabel(320_000), sizeLabel(1_440_000)]).toEqual([
      '1 КБ',
      '320 КБ',
      '1,4 МБ',
    ]);
  });
});
