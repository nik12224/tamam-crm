import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { IInvite, IPerson } from '../../server/domain/invite';
import { api } from '../../shared/api/client';
import { toast } from '../../shared/ui/toast';

export type { IInvite, IPerson };

const keys = { invites: ['invites'] as const, people: ['invites', 'people'] as const };
/** Пока открыты Настройки, новые люди появляются в списке сами. */
const POLL_MS = 15_000;

export function useInvites() {
  return useQuery({
    queryKey: keys.invites,
    queryFn: ({ signal }) =>
      api<{ items: IInvite[] }>('/api/v2/invites', { signal }).then((r) => r.items),
    refetchInterval: POLL_MS,
  });
}

export function usePeople() {
  return useQuery({
    queryKey: keys.people,
    queryFn: ({ signal }) =>
      api<{ items: IPerson[] }>('/api/v2/invites/people', { signal }).then((r) => r.items),
    refetchInterval: POLL_MS,
  });
}

const ERRORS: Record<string, string> = {
  too_many_invites: 'Слишком много работающих ссылок. Выключите лишние.',
};

export function useCreateInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { note: string; maxUses: number; days: number }) =>
      api<{ item: IInvite }>('/api/v2/invites', { method: 'POST', body }).then((r) => r.item),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.invites }),
    onError: (err) => toast.show(ERRORS[err.message] ?? err.message),
  });
}

export function useDisableInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ ok: true }>(`/api/v2/invites/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.invites }),
    onError: (err) => toast.show(err.message),
  });
}

export function useSetPersonDisabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { id: string; disabled: boolean }) =>
      api<{ ok: true }>(`/api/v2/invites/people/${p.id}`, {
        method: 'PATCH',
        body: { disabled: p.disabled },
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.people }),
    onError: (err) => toast.show(err.message),
  });
}

/** Одноразовая ссылка сброса пароля для человека. Токен виден один раз, прежняя ссылка гаснет. */
export function useResetLink() {
  return useMutation({
    mutationFn: (id: string) =>
      api<{ token: string; expires: number }>(`/api/v2/invites/people/${id}/reset`, {
        method: 'POST',
        body: {},
      }),
    onError: (err) => toast.show(err.message),
  });
}
