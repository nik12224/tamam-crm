import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TAiKind, TAiPermission } from '../../server/config/ai';
import { api } from '../../shared/api/client';
import { toast } from '../../shared/ui/toast';

export interface IAiTokenDto {
  id: string;
  name: string;
  kind: TAiKind;
  permissions: TAiPermission[];
  created: number;
  lastUsed: number | null;
}

export interface IAiLogDto {
  id: number;
  tokenName: string;
  at: number;
  action: string;
  leadId: string;
  summary: string;
}

export interface INewToken {
  name: string;
  kind: TAiKind;
  permissions: readonly TAiPermission[];
}

const keys = { tokens: ['ai', 'tokens'] as const, log: ['ai', 'log'] as const };
const POLL_MS = 3000;

/** Токены. refetch: опрашивать каждые 3 секунды, пока ждём первого обращения нейросети. */
export function useAiTokens(refetch = false) {
  return useQuery({
    queryKey: keys.tokens,
    queryFn: ({ signal }) =>
      api<{ items: IAiTokenDto[] }>('/api/v2/ai/tokens', { signal }).then((r) => r.items),
    refetchInterval: refetch ? POLL_MS : false,
  });
}

export function useAiLog() {
  return useQuery({
    queryKey: keys.log,
    queryFn: ({ signal }) =>
      api<{ items: IAiLogDto[] }>('/api/v2/ai/log', { signal }).then((r) => r.items),
  });
}

export function useCreateAiToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: INewToken) =>
      api<{ token: string; item: IAiTokenDto }>('/api/v2/ai/tokens', { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.tokens }),
    onError: (err) => toast.show(err.message),
  });
}

export function useRevokeAiToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ ok: true }>(`/api/v2/ai/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.show('Нейросеть отключена');
      void qc.invalidateQueries({ queryKey: keys.tokens });
    },
    onError: (err) => toast.show(err.message),
  });
}

/** Поменять галочки прав у подключённой нейросети: ссылка подключения остаётся прежней. */
export function useSetAiPermissions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; permissions: readonly TAiPermission[] }) =>
      api<{ item: IAiTokenDto }>(`/api/v2/ai/tokens/${encodeURIComponent(v.id)}`, {
        method: 'PATCH',
        body: { permissions: v.permissions },
      }),
    onSuccess: () => {
      toast.show('Доступ обновлён');
      void qc.invalidateQueries({ queryKey: keys.tokens });
    },
    onError: (err) => toast.show(err.message),
  });
}
