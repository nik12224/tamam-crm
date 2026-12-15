import { describe, expect, it } from 'vitest';
import type { SiteDto } from '../../shared/api/types';
import { bySiteUpdated, matchSite } from './siteMeta';

const site = (over: Partial<SiteDto>): SiteDto => ({
  id: 'a',
  leadId: null,
  title: 'Демо кофейни',
  kind: 'demo',
  url: 'https://zerno.example.com',
  city: 'Дербент',
  niche: 'Кофейня',
  note: 'меню на два языка',
  created: 1,
  updated: 1,
  ...over,
});

describe('matchSite', () => {
  it('пустой запрос показывает всё', () => {
    expect(matchSite(site({}), '  ')).toBe(true);
  });
  it('ищет по названию, адресу, городу, нише и заметке без учёта регистра', () => {
    expect(matchSite(site({}), 'КОФЕЙНИ')).toBe(true);
    expect(matchSite(site({}), 'zerno')).toBe(true);
    expect(matchSite(site({}), 'дербент')).toBe(true);
    expect(matchSite(site({}), 'два языка')).toBe(true);
    expect(matchSite(site({}), 'барбершоп')).toBe(false);
  });
});

describe('bySiteUpdated', () => {
  it('ставит свежие выше', () => {
    const list = [site({ id: 'old', updated: 1 }), site({ id: 'new', updated: 9 })];
    expect(list.sort(bySiteUpdated).map((x) => x.id)).toEqual(['new', 'old']);
  });
});
