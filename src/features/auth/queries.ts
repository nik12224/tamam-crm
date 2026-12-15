import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchMe, postChangePassword, postLogout, postLogoutAll } from './api';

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
    onSuccess: (r) => qc.setQueryData(ME_KEY, r.user),
  });
}

/** Выход: сервер убирает сессию, дальше уходим на страницу входа. */
export function useLogout(all: boolean) {
  return useMutation({
    mutationFn: all ? postLogoutAll : postLogout,
    onSuccess: () => location.assign('/login.html'),
  });
}
