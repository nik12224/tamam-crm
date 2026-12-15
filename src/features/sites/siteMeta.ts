import type { SiteDto, TSiteKind } from '../../shared/api/types';

export const SITE_KIND_LABELS: Record<TSiteKind, string> = {
  mine: 'Мой',
  client: 'Клиента',
  demo: 'Демо',
  razbor: 'Разбор',
};

export const SITE_KINDS_ORDER: TSiteKind[] = ['demo', 'razbor', 'client', 'mine'];

export type TSiteFilter = 'all' | TSiteKind;

/** Поиск по названию, адресу, городу, нише и заметке. */
export function matchSite(x: SiteDto, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [x.title, x.url, x.city, x.niche, x.note].join(' ').toLowerCase().includes(needle);
}

/** Сначала свежие. */
export const bySiteUpdated = (a: SiteDto, b: SiteDto): number => b.updated - a.updated;
