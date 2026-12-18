import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { MS_PER_SECOND } from '../../shared/config/time';
import { toast } from '../../shared/ui/toast';

export type TAdviceStatus = 'waiting' | 'thinking' | 'done' | 'error';

export interface IAdviceDto {
  id: string;
  leadId: string;
  status: TAdviceStatus;
  result: string;
  error: string;
  leadUpdated: number;
  created: number;
  started: number | null;
  done: number | null;
}

export interface IHelperState {
  has: boolean;
  online: boolean;
}

export interface ILeadAdvice {
  advice: IAdviceDto | null;
  helper: IHelperState;
}

export interface IHelperDto {
  id: string;
  name: string;
  created: number;
  lastSeen: number | null;
  online: boolean;
}

export const adviceKeys = {
  all: ['advice'] as const,
  lead: (id: string) => ['advice', 'lead', id] as const,
  helpers: ['advice', 'helpers'] as const,
};

/** Как часто карточка уточняет, онлайн ли помощник. Сам совет приносит живое обновление. */
const HELPER_SECONDS = 15;
const HELPER_POLL_MS = HELPER_SECONDS * MS_PER_SECOND;
/** Пока ждём первого запуска нового помощника, спрашиваем чаще. */
const HELPER_WAIT_SECONDS = 5;
const HELPER_WAIT_MS = HELPER_WAIT_SECONDS * MS_PER_SECOND;

const enc = encodeURIComponent;

export function useLeadAdvice(leadId: string) {
  return useQuery({
    queryKey: adviceKeys.lead(leadId),
    queryFn: ({ signal }) => api<ILeadAdvice>(`/api/v2/advice/lead/${enc(leadId)}`, { signal }),
    refetchInterval: HELPER_POLL_MS,
  });
}

export function useRequestAdvice(leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<ILeadAdvice>(`/api/v2/advice/lead/${enc(leadId)}`, { method: 'POST' }),
    onSuccess: (data) => qc.setQueryData(adviceKeys.lead(leadId), data),
    onError: () => toast.show('Не получилось попросить совет. Попробуйте ещё раз.'),
  });
}

export function useHelpers(poll = false) {
  return useQuery({
    queryKey: adviceKeys.helpers,
    queryFn: ({ signal }) =>
      api<{ items: IHelperDto[] }>('/api/v2/advice/helpers', { signal }).then((r) => r.items),
    refetchInterval: poll ? HELPER_WAIT_MS : HELPER_POLL_MS,
  });
}

export function useCreateHelper() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      api<{ token: string; item: IHelperDto }>('/api/v2/advice/helpers', {
        method: 'POST',
        body: { name },
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: adviceKeys.helpers }),
    onError: () => toast.show('Не получилось создать ключ помощника'),
  });
}

export function useRevokeHelper() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/v2/advice/helpers/${enc(id)}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: adviceKeys.all }),
  });
}
