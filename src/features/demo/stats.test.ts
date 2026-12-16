import { describe, expect, it } from 'vitest';
import type { TLeadDto } from '../../shared/api/types';
import { demoStatsByLead, hotLeads } from './stats';

const lead = (id: string, stage = 'wrote') => ({ id, stage }) as TLeadDto;
const NOW = 1_800_000_000_000;
const H = 3_600_000;

describe('открытия демо', () => {
  const opens = [
    { id: 1, siteId: 's1', leadId: 'a', at: NOW - 5 * H },
    { id: 2, siteId: 's1', leadId: 'a', at: NOW - 1 * H },
    { id: 3, siteId: 's2', leadId: 'b', at: NOW - 30 * H },
    { id: 4, siteId: 's3', leadId: null, at: NOW - 1 * H },
    { id: 5, siteId: 's4', leadId: 'c', at: NOW - 2 * H },
  ];

  it('считает по лидам и берёт последнее открытие', () => {
    const m = demoStatsByLead(opens);
    expect(m.get('a')).toEqual({ count: 2, lastAt: NOW - 1 * H });
    expect(m.has('null')).toBe(false);
    expect(m.size).toBe(3);
  });

  it('горячие: только за сутки, только лиды в работе, свежие сверху', () => {
    const leads = [lead('a'), lead('b'), lead('c'), lead('d', 'lost')];
    expect(hotLeads(leads, opens, NOW).map((l) => l.id)).toEqual(['a', 'c']);
    expect(hotLeads([lead('c', 'lost')], opens, NOW)).toEqual([]);
  });
});
