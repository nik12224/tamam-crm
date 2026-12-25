import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api } from '../../shared/api/client';
import { LIVE_OFFLINE_WARN_MS, LIVE_POLL_MS } from '../../shared/config/ui';
import { toast } from '../../shared/ui/toast';
import { adviceKeys } from '../advice/queries';
import { demoKeys } from '../demo/queries';
import { leadKeys } from '../leads/queries';
import { projectKeys } from '../projects/queries';
import { siteKeys } from '../sites/queries';
import { touchKeys } from '../touches/queries';
import { isLiveHeld, onLiveReleased } from './hold';

export const liveKeys = { version: ['live', 'version'] as const };

const OFFLINE_TEXT =
  'Нет связи с сервером. Данные могут быть не самыми свежими, CRM пробует снова.';
const BACK_ONLINE_TEXT = 'Связь вернулась, данные обновлены';

/** Перечитать всё, что могло поменяться на другом устройстве или от нейросети. */
function refreshData(qc: QueryClient): void {
  for (const queryKey of [
    adviceKeys.all,
    leadKeys.all,
    siteKeys.all,
    projectKeys.all,
    touchKeys.all,
    demoKeys.opens,
    demoKeys.links,
  ])
    void qc.invalidateQueries({ queryKey });
}

/**
 * Живое обновление экрана. Раз в LIVE_POLL_MS спрашивает у сервера номер версии своих данных
 * (одна строка в базе). Номер вырос: перечитывает лидов, сайты, касания и открытия демо.
 * В скрытой вкладке не опрашивает, при возврате сразу спрашивает. Пока идёт своя запись
 * или человек тащит карточку, обновление откладывается. Ставится один раз в оболочке.
 */
export function useLiveSync(): void {
  const qc = useQueryClient();
  const { data, error, dataUpdatedAt, errorUpdatedAt } = useQuery({
    queryKey: liveKeys.version,
    queryFn: ({ signal }) =>
      api<{ version: number }>('/api/v2/changes', { signal }).then((r) => r.version),
    refetchInterval: LIVE_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    staleTime: 0,
    retry: false,
  });

  const seen = useRef<number | null>(null);
  const pending = useRef(false);

  // Отложенное обновление выполняется, как только снята пауза и закончились свои записи.
  useEffect(() => {
    const flush = () => {
      if (!pending.current || isLiveHeld() || qc.isMutating() > 0) return;
      pending.current = false;
      refreshData(qc);
    };
    const offHold = onLiveReleased(flush);
    const offMut = qc.getMutationCache().subscribe(flush);
    return () => {
      offHold();
      offMut();
    };
  }, [qc]);

  useEffect(() => {
    if (data === undefined) return;
    if (seen.current === null) {
      seen.current = data; // первый ответ: данные и так только что загрузились
      return;
    }
    if (data === seen.current) return;
    seen.current = data;
    if (isLiveHeld() || qc.isMutating() > 0) pending.current = true;
    else refreshData(qc);
  }, [data, dataUpdatedAt, qc]);

  // Ошибки сети молча: тихий повтор следующим опросом, одно уведомление после минуты без связи.
  const failSince = useRef<number | null>(null);
  const warned = useRef(false);
  useEffect(() => {
    if (!error) return;
    const now = Date.now();
    failSince.current ??= now;
    if (!warned.current && now - failSince.current >= LIVE_OFFLINE_WARN_MS) {
      warned.current = true;
      toast.show(OFFLINE_TEXT);
    }
  }, [error, errorUpdatedAt]);
  useEffect(() => {
    if (error || !dataUpdatedAt) return;
    failSince.current = null;
    if (warned.current) {
      warned.current = false;
      refreshData(qc);
      toast.show(BACK_ONLINE_TEXT);
    }
  }, [error, dataUpdatedAt, qc]);
}
