import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { SiteDto } from '../../shared/api/types';

export const siteKeys = { all: ['sites'] as const };

export function useSites() {
  return useQuery({
    queryKey: siteKeys.all,
    queryFn: ({ signal }) =>
      api<{ items: SiteDto[] }>('/api/v2/sites', { signal }).then((r) => r.items),
  });
}
