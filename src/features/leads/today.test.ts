import { describe, expect, it } from 'vitest';
import type { TLeadDto } from '../../shared/api/types';
import { DEFAULT_FUNNEL, stageMeta } from '../../shared/config/stages';
import { dueColumns, stageColumns } from '../board/columns';
import { stepCell } from './stepCell';
import { groupToday, leadCounters } from './today';

const NOW = new Date(2026, 11, 28, 12, 0);
const lead = (id: string, over: Partial<TLeadDto> = {}): TLeadDto =>
  ({
    id,
    stage: 'paid',
    client: false,
    amount: '',
    next: '',
    nextDate: '',
    nextTime: '',
    nextActionOwner: 'me',
    nextActionType: 'message',
    waitingSince: null,
    ...over,
  }) as TLeadDto;
const ids = (list: TLeadDto[]) => list.map((l) => l.id);

describe('клиент', () => {
  const leads = [
    lead('ждём оплату'),
    lead('без шага', { client: true }),
    lead('без срока', { client: true, nextActionOwner: 'client', waitingSince: 1 }),
    lead('со сроком', { client: true, nextDate: '2026-12-28' }),
    lead('просрочен', { client: true, nextDate: '2026-12-27' }),
  ];

  it('в воронке и активных его нет', () => {
    const paid = stageColumns(leads, DEFAULT_FUNNEL).find((c) => c.id === 'paid')!;
    expect(ids(paid.leads)).toEqual(['ждём оплату']);
    expect(ids(dueColumns(leads, NOW).flatMap((c) => c.leads))).toEqual(['ждём оплату']);
    expect(leadCounters(leads, '2026-12-28')).toEqual({ todo: 2, waiting: 0, active: 1 });
  });

  it('в «Сегодня» приходит только с шагом на срок', () => {
    const g = groupToday(leads, NOW);
    expect(ids(g.today)).toEqual(['со сроком']);
    expect(ids(g.overdue)).toEqual(['просрочен']);
    expect(ids(g.noStep)).toEqual(['ждём оплату']);
    expect(g.waiting).toEqual([]);
  });

  it('в списке подписан «Клиент» и без упрёка «Нет шага»', () => {
    expect(stageMeta(leads[0]!, DEFAULT_FUNNEL).label).toBe('Ждём оплату');
    expect(stageMeta(leads[1]!, DEFAULT_FUNNEL).label).toBe('Клиент');
    expect(stepCell(leads[1]!).text).toBe('');
    expect(stepCell(leads[0]!).text).toBe('Нет шага');
  });
});
