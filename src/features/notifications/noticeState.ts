import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { MS_PER_MINUTE } from '../../shared/config/time';
import { api } from '../../shared/api/client';

interface IMark {
  id: string;
  read: boolean;
  popped: boolean;
}

const KEY = ['me', 'notices'] as const;
/** Раз в минуту подтягиваем отметки с других устройств. */
const SYNC_MS = MS_PER_MINUTE;

type TFlags = { read?: boolean; popped?: boolean };

/**
 * Что прочитано и что уже всплывало. Хранится на сервере, поэтому одинаково на всех устройствах.
 * ready: отметки загружены; пока их нет, уведомления не показываем, чтобы прочитанное не всплыло снова.
 */
export function useNoticeState() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) =>
      api<{ items: IMark[] }>('/api/me/notices', { signal }).then((r) => r.items),
    refetchInterval: SYNC_MS,
  });

  const { read, popped } = useMemo(() => {
    const r = new Set<string>();
    const p = new Set<string>();
    for (const m of q.data ?? []) {
      if (m.read) r.add(m.id);
      if (m.popped) p.add(m.id);
    }
    return { read: r as ReadonlySet<string>, popped: p as ReadonlySet<string> };
  }, [q.data]);

  const mark = useMutation({
    mutationFn: (v: { ids: readonly string[] } & TFlags) =>
      api<{ ok: true }>('/api/me/notices', { method: 'POST', body: v }),
    // сразу в интерфейсе, сервер догоняет
    onMutate: (v) => {
      qc.setQueryData<IMark[]>(KEY, (old = []) => {
        const byId = new Map(old.map((m) => [m.id, m]));
        for (const id of v.ids) {
          const cur = byId.get(id) ?? { id, read: false, popped: false };
          byId.set(id, { id, read: cur.read || !!v.read, popped: cur.popped || !!v.popped });
        }
        return [...byId.values()];
      });
    },
  });

  return {
    ready: q.data !== undefined,
    read,
    popped,
    markRead: (ids: readonly string[]) => ids.length > 0 && mark.mutate({ ids, read: true }),
    markPopped: (ids: readonly string[]) => ids.length > 0 && mark.mutate({ ids, popped: true }),
  };
}
