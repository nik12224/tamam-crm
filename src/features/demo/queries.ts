import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '../../shared/api/client';
import { MS_PER_DAY } from '../../shared/config/time';

export interface IDemoLinkStat {
  siteId: string;
  slug: string;
  opens: number;
  lastAt: number | null;
}

export interface IDemoOpen {
  id: number;
  siteId: string;
  leadId: string | null;
  at: number;
}

export const demoKeys = {
  links: ['demo', 'links'] as const,
  opens: ['demo', 'opens'] as const,
};

/** Открытия старше этого срока в уведомления и «Сегодня» не попадают. */
export const DEMO_FRESH_MS = MS_PER_DAY;

/** Короткая ссылка на странице: домен CRM и слово. */
export const demoUrl = (slug: string, origin = location.origin): string => `${origin}/d/${slug}`;

export function useDemoLinks() {
  return useQuery({
    queryKey: demoKeys.links,
    queryFn: ({ signal }) =>
      api<{ items: IDemoLinkStat[] }>('/api/v2/demo/links', { signal }).then((r) => r.items),
  });
}

/** Карта «сайт → ссылка и статистика». */
export function useDemoLinkMap(): ReadonlyMap<string, IDemoLinkStat> {
  const { data } = useDemoLinks();
  return useMemo(() => new Map((data ?? []).map((x) => [x.siteId, x])), [data]);
}

/** Открытия за последние двое суток. Новое открытие приносит живое обновление (features/live) за несколько секунд. */
export function useDemoOpens() {
  const q = useQuery({
    queryKey: demoKeys.opens,
    queryFn: ({ signal }) =>
      api<{ items: IDemoOpen[] }>(`/api/v2/demo/opens?from=${Date.now() - 2 * MS_PER_DAY}`, {
        signal,
      }).then((r) => r.items),
  });
  return { opens: q.data ?? [], ready: q.data !== undefined };
}

/** Создаёт ссылку для сайта (если её не было) и возвращает слово. */
export function useCreateDemoLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (siteId: string) =>
      api<{ slug: string }>('/api/v2/demo/links', { method: 'POST', body: { siteId } }).then(
        (r) => r.slug,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: demoKeys.links }),
  });
}

export function useChangeDemoSlug() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ siteId, slug }: { siteId: string; slug: string }) =>
      api<{ slug: string }>(`/api/v2/demo/links/${encodeURIComponent(siteId)}`, {
        method: 'PATCH',
        body: { slug },
      }).then((r) => r.slug),
    onSuccess: () => qc.invalidateQueries({ queryKey: demoKeys.links }),
  });
}
