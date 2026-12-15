import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { LeadDto } from '../../shared/api/types';

export const leadKeys = {
  all: ['leads'] as const,
  list: () => [...leadKeys.all, 'list'] as const,
};

/** Все лиды. Фильтры и сортировки считаются на клиенте: лидов сотни, не тысячи. */
export function useLeads() {
  return useQuery({
    queryKey: leadKeys.list(),
    queryFn: ({ signal }) => api<{ items: LeadDto[] }>('/api/v2/leads', { signal }).then((r) => r.items),
  });
}
