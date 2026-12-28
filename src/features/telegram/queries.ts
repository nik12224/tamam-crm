import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ITelegramState } from '../../server/domain/telegram';
import { api } from '../../shared/api/client';
import { toast } from '../../shared/ui/toast';

const KEY = ['telegram'] as const;
const POLL_MS = 3000;

/** Подключён ли Telegram. waiting: ссылку открыли, ждём, пока человек нажмёт «Да» в боте. */
export function useTelegram(waiting = false) {
  return useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => api<ITelegramState>('/api/v2/telegram', { signal }),
    refetchInterval: (q) => (waiting && !q.state.data?.link ? POLL_MS : false),
  });
}

/** Одноразовая ссылка в бота. Работает 10 минут. */
export function useTelegramLink() {
  return useMutation({
    mutationFn: () => api<{ url: string }>('/api/v2/telegram/link', { method: 'POST', body: {} }),
    onError: (err) => toast.show(err.message),
  });
}

export function useTelegramOff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ ok: true }>('/api/v2/telegram', { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (err) => toast.show(err.message),
  });
}
