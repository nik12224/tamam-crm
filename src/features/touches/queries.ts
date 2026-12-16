import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { todayIso } from '../../shared/lib/date';

export const touchKeys = { all: ['touches'] as const };

/** Начало сегодняшнего дня по часам человека, мс: границу дня знает только его устройство. */
export const startOfDay = (now = new Date()): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

/** Сколько разных лидов получили касание сегодня. Один лид за день считается один раз. */
export function useTodayTouches(now = new Date()): number | undefined {
  const day = todayIso(now);
  const q = useQuery({
    queryKey: [...touchKeys.all, day],
    queryFn: ({ signal }) =>
      api<{ items: { leadId: string; at: number }[] }>(
        `/api/v2/leads/touches?from=${startOfDay(now)}`,
        { signal },
      ).then((r) => new Set(r.items.map((t) => t.leadId)).size),
  });
  return q.data;
}
