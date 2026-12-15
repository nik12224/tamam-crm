import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { SiteDto } from '../../shared/api/types';
import { toast } from '../../shared/ui/toast';

export const siteKeys = { all: ['sites'] as const };

export function useSites() {
  return useQuery({
    queryKey: siteKeys.all,
    queryFn: ({ signal }) =>
      api<{ items: SiteDto[] }>('/api/v2/sites', { signal }).then((r) => r.items),
  });
}

const enc = encodeURIComponent;
const FAILED = 'Не получилось сохранить сайт';

export type TSiteInput = Pick<
  SiteDto,
  'title' | 'kind' | 'url' | 'city' | 'niche' | 'note' | 'leadId'
>;

/** Новый сайт: после ответа сервера список обновляется. */
export function useCreateSite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<TSiteInput> & { title: string }) =>
      api<{ site: SiteDto }>('/api/v2/sites', { method: 'POST', body }).then((r) => r.site),
    onSuccess: () => qc.invalidateQueries({ queryKey: siteKeys.all }),
    onError: (e: Error) => toast.show(`${FAILED}: ${e.message}`),
  });
}

/** Правка сайта: в списке меняется сразу, при ошибке откатывается. */
export function usePatchSite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<TSiteInput> }) =>
      api<{ site: SiteDto }>(`/api/v2/sites/${enc(id)}`, { method: 'PATCH', body: patch }).then(
        (r) => r.site,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: siteKeys.all }),
    onError: (e: Error) => toast.show(`${FAILED}: ${e.message}`),
  });
}

export function useDeleteSite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<unknown>(`/api/v2/sites/${enc(id)}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: siteKeys.all }),
    onError: (e: Error) => toast.show(`Не получилось удалить сайт: ${e.message}`),
  });
}
