import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { IFunnelState } from '../../server/domain/funnel';
import type { TFunnelInput } from '../../server/validation/funnel';
import { api } from '../../shared/api/client';
import { DEFAULT_FUNNEL, type TFunnel } from '../../shared/config/stages';

export const stageKeys = { all: ['stages'] as const };
const URL = '/api/v2/stages';

/**
 * Стадии воронки человека. Свежие приходят вместе со списком лидов (см. useLeads), поэтому сам
 * запрос нужен один раз, пока лиды ещё не загрузились.
 */
export function useFunnelState() {
  return useQuery({
    queryKey: stageKeys.all,
    queryFn: ({ signal }) => api<IFunnelState>(URL, { signal }),
    staleTime: Infinity,
  });
}

export const useFunnel = (): TFunnel => useFunnelState().data?.stages ?? DEFAULT_FUNNEL;

/** Сохраняет стадии и ждёт свежих лидов: часть из них могла переехать. */
export function useSaveStages() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TFunnelInput) => api<IFunnelState>(URL, { method: 'PUT', body: input }),
    onSuccess: async (saved) => {
      await qc.invalidateQueries({ queryKey: ['leads'] });
      qc.setQueryData(stageKeys.all, saved);
    },
  });
}
