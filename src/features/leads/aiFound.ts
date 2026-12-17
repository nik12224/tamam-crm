import type { TLeadDto } from '../../shared/api/types';

/** Метка «найден нейросетью, проверьте»: её ставит сервер, когда нейросеть создаёт лида с источником. */
export interface IAiFound {
  source: string;
  at: number;
  by: string;
}

export function aiFoundOf(l: Pick<TLeadDto, 'extra'>): IAiFound | null {
  const v = l.extra?.aiFound;
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  return {
    source: typeof r.source === 'string' ? r.source : '',
    at: typeof r.at === 'number' ? r.at : 0,
    by: typeof r.by === 'string' ? r.by : '',
  };
}

/** Источник можно открыть ссылкой только если это http или https. */
export const sourceUrl = (source: string): string | null =>
  /^https?:\/\//i.test(source) ? source : null;
