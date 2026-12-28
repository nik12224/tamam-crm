import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  IAccess,
  IProjectExtras,
  IProjectFile,
  IRenewal,
} from '../../server/domain/projectExtras';
import type {
  TAccessCreateInput,
  TAccessPatchInput,
  TLinkCreateInput,
  TRenewalCreateInput,
  TRenewalPatchInput,
} from '../../server/validation/extras';
import { api } from '../../shared/api/client';
import { toast } from '../../shared/ui/toast';
import { projectKeys } from './queries';

// ключ начинается с projectKeys.all: живое обновление перечитывает его вместе с проектами
const extrasKey = [...projectKeys.all, 'extras'] as const;
const EMPTY: IProjectExtras = { accesses: [], renewals: [], files: [], vault: true };

/** Доступы (без паролей), продления и файлы всех проектов. */
export function useExtras() {
  const q = useQuery({
    queryKey: extrasKey,
    queryFn: ({ signal }) => api<IProjectExtras>('/api/v2/extras', { signal }),
  });
  return { ...q, data: q.data ?? EMPTY };
}

/** Перечитать вкладки и историю проекта после своей записи. */
export function useRefreshExtras() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: projectKeys.all });
}

/** Запись: отправить, перечитать, при ошибке сказать словами. Окно закрывается уже со свежими данными. */
function useSend<V, R>(send: (v: V) => Promise<R>) {
  const refresh = useRefreshExtras();
  return useMutation({
    mutationFn: send,
    onSuccess: refresh,
    onError: (err: Error) => toast.show(err.message),
    // в правке доступа есть пароль: после отправки в памяти его не держим
    gcTime: 0,
  });
}

export const useCreateAccess = () =>
  useSend((body: TAccessCreateInput) =>
    api<{ access: IAccess }>('/api/v2/accesses', { method: 'POST', body }),
  );
export const usePatchAccess = () =>
  useSend(({ id, patch }: { id: string; patch: TAccessPatchInput }) =>
    api<{ access: IAccess }>(`/api/v2/accesses/${id}`, { method: 'PATCH', body: patch }),
  );
export const useDeleteAccess = () =>
  useSend((id: string) => api(`/api/v2/accesses/${id}`, { method: 'DELETE' }));

/** Пароль спрашиваем только по нажатию и мимо кеша. Сервер пишет просмотр в историю. */
export const revealPassword = (id: string): Promise<string> =>
  api<{ password: string }>(`/api/v2/accesses/${id}/reveal`, { method: 'POST' }).then(
    (r) => r.password,
  );

export const useCreateRenewal = () =>
  useSend((body: TRenewalCreateInput) =>
    api<{ renewal: IRenewal }>('/api/v2/renewals', { method: 'POST', body }),
  );
export const usePatchRenewal = () =>
  useSend(({ id, patch }: { id: string; patch: TRenewalPatchInput }) =>
    api<{ renewal: IRenewal }>(`/api/v2/renewals/${id}`, { method: 'PATCH', body: patch }),
  );
export const useDeleteRenewal = () =>
  useSend((id: string) => api(`/api/v2/renewals/${id}`, { method: 'DELETE' }));
/**
 * «Продлил». onDone стоит в самом хуке: после записи продление переезжает в другую группу,
 * прежний список исчезает, и обработчик из mutate() уже не вызвался бы.
 */
export function useRenew(onDone: (before: IRenewal, after: IRenewal) => void) {
  const refresh = useRefreshExtras();
  return useMutation({
    mutationFn: (r: IRenewal) =>
      api<{ renewal: IRenewal }>(`/api/v2/renewals/${r.id}/renew`, { method: 'POST' }),
    onSuccess: ({ renewal }, before) => {
      onDone(before, renewal);
      return refresh();
    },
    onError: (err: Error) => toast.show(err.message),
  });
}

export const useCreateLink = () =>
  useSend((body: TLinkCreateInput) =>
    api<{ file: IProjectFile }>('/api/v2/files', { method: 'POST', body }),
  );
export const useRenameFile = () =>
  useSend(({ id, title }: { id: string; title: string }) =>
    api<{ file: IProjectFile }>(`/api/v2/files/${id}`, { method: 'PATCH', body: { title } }),
  );
export const useDeleteFile = () =>
  useSend((id: string) => api(`/api/v2/files/${id}`, { method: 'DELETE' }));
