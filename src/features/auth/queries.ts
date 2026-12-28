import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { loginPath } from '../../shared/lib/telegram';
import {
  fetchMe,
  type IMe,
  postChangePassword,
  postLogout,
  postLogoutAll,
  postRecoveryCode,
} from './api';

const ME_KEY = ['me'] as const;

/** Кто вошёл. Сам по себе не меняется, поэтому без опроса раз в 20 секунд. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: fetchMe,
    refetchInterval: false,
    staleTime: Infinity,
  });
}

export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: postChangePassword,
    // Ответ не знает, владелец ли это и есть ли код восстановления: берём из уже загруженного.
    onSuccess: (r) => qc.setQueryData<IMe>(ME_KEY, (old) => ({ ...old, ...r.user })),
  });
}

/** Новый код восстановления пароля. Отметка «код есть» обновляется сразу. */
export function useCreateRecoveryCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: postRecoveryCode,
    onSuccess: (r) =>
      qc.setQueryData<IMe>(ME_KEY, (old) => (old ? { ...old, recovery: r.created } : old)),
  });
}

/** Выход: сервер убирает сессию, дальше уходим на страницу входа. */
export function useLogout(all: boolean) {
  return useMutation({
    mutationFn: all ? postLogoutAll : postLogout,
    onSuccess: () => location.assign(loginPath()),
  });
}
