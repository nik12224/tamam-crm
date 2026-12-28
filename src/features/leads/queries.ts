import { splitPhone } from '../../server/domain/phone';
import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type {
  TCompleteStepInput,
  IHistoryItem,
  TLeadDto,
  LeadCreate,
  LeadPatch,
} from '../../shared/api/types';
import { toast } from '../../shared/ui/toast';
import { askForProject } from '../projects/formStore';
import { duplicateOf } from './duplicates';
import type { IFunnelState } from '../../server/domain/funnel';
import { stageKeys } from '../stages/queries';
import { touchKeys } from '../touches/queries';

export const leadKeys = {
  all: ['leads'] as const,
  list: () => [...leadKeys.all, 'list'] as const,
  history: (id: string) => [...leadKeys.all, 'history', id] as const,
};

/**
 * Все лиды. Фильтры и сортировки считаются на клиенте: лидов сотни, не тысячи.
 * Вместе с ними приходят стадии воронки: лид не должен оказаться на стадии, которую экран не знает.
 */
export function useLeads() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: leadKeys.list(),
    queryFn: async ({ signal }) => {
      const r = await api<{ items: TLeadDto[]; funnel: IFunnelState }>('/api/v2/leads', { signal });
      qc.setQueryData(stageKeys.all, r.funnel);
      return r.items;
    },
  });
}

export function useLeadHistory(id: string) {
  return useQuery({
    queryKey: leadKeys.history(id),
    queryFn: ({ signal }) =>
      api<{ items: IHistoryItem[] }>(`/api/v2/leads/${encodeURIComponent(id)}/history`, {
        signal,
      }).then((r) => r.items),
  });
}

const enc = encodeURIComponent;

/** Применяет правку к лиду локально, чтобы интерфейс ответил сразу. Сервер потом пришлёт точный лид. */
export function applyPatch(l: TLeadDto, p: LeadPatch, now = Date.now()): TLeadDto {
  const { extra, nextActionOwner, links, allowDuplicate: _allow, ...rest } = p;
  const out: TLeadDto = { ...l };
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) Object.assign(out, { [k]: v });
  // стал ли лид клиентом, скажет сервер; ушёл с «Ждём оплату»: точно снова в воронке
  if (p.stage && p.stage !== 'paid') out.client = false;
  if (links) out.links = links;
  if (typeof p.phone === 'string') out.phones = splitPhone(p.phone);
  if (extra) {
    const merged = { ...l.extra };
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) delete merged[k];
      else merged[k] = v;
    }
    out.extra = merged;
  }
  if (nextActionOwner) {
    out.waitingSince = nextActionOwner === 'client' ? (l.waitingSince ?? now) : null;
    out.nextActionOwner = nextActionOwner;
  }
  out.updated = now;
  return out;
}

const replaceLead = (qc: QueryClient, lead: TLeadDto) =>
  qc.setQueryData<TLeadDto[]>(leadKeys.list(), (old) =>
    old?.map((l) => (l.id === lead.id ? lead : l)),
  );

/** Откат оптимистичной правки при ошибке и понятное сообщение. */
function useRollback(qc: QueryClient) {
  return (err: Error, prev: TLeadDto[] | undefined, retry?: () => void) => {
    if (prev) qc.setQueryData(leadKeys.list(), prev);
    toast.show(err.message, retry ? { label: 'Повторить', run: retry } : undefined);
  };
}

async function snapshot(qc: QueryClient): Promise<TLeadDto[] | undefined> {
  await qc.cancelQueries({ queryKey: leadKeys.list() });
  return qc.getQueryData<TLeadDto[]>(leadKeys.list());
}

/** Правка полей лида (стадия, шаг, поля карточки). */
export function usePatchLead() {
  const qc = useQueryClient();
  const rollback = useRollback(qc);
  const again = useRef<(v: { id: string; patch: LeadPatch }) => void>(() => {});
  const mutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LeadPatch }) =>
      api<{ lead: TLeadDto }>(`/api/v2/leads/${enc(id)}`, { method: 'PATCH', body: patch }).then(
        (r) => r.lead,
      ),
    onMutate: async ({ id, patch }) => {
      const prev = await snapshot(qc);
      qc.setQueryData<TLeadDto[]>(leadKeys.list(), (old) =>
        old?.map((l) => (l.id === id ? applyPatch(l, patch) : l)),
      );
      return { prev };
    },
    onError: (err, v, ctx) => {
      const dup = duplicateOf(err);
      if (!dup) return rollback(err, ctx?.prev, () => again.current(v));
      // Такой номер уже есть: откатываем и даём сохранить всё равно.
      if (ctx?.prev) qc.setQueryData(leadKeys.list(), ctx.prev);
      toast.show(`Такой номер уже есть у лида ${dup.name ? `«${dup.name}»` : ''}`.trim(), {
        label: 'Сохранить всё равно',
        run: () => again.current({ ...v, patch: { ...v.patch, allowDuplicate: true } }),
      });
    },
    onSuccess: (lead, _v, ctx) => {
      replaceLead(qc, lead);
      // лид дошёл до денег: предлагаем завести проект
      const was = ctx?.prev?.find((l) => l.id === lead.id)?.stage;
      if (lead.stage === 'paid' && was && was !== 'paid') askForProject(lead.id);
    },
    onSettled: (_d, _e, { id }) => {
      void qc.invalidateQueries({ queryKey: leadKeys.history(id) });
      void qc.invalidateQueries({ queryKey: touchKeys.all });
    },
  });
  again.current = (v) => mutation.mutate(v);
  return mutation;
}

/** «✓ Готово»: итог, новый шаг или пауза и отказ. Ответ сервера сразу кладём в кеш. */
export function useCompleteStep() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: TCompleteStepInput }) =>
      api<{ lead: TLeadDto; history: IHistoryItem[] }>(`/api/v2/leads/${enc(id)}/complete-step`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: ({ lead, history }) => {
      replaceLead(qc, lead);
      qc.setQueryData(leadKeys.history(lead.id), history);
      void qc.invalidateQueries({ queryKey: touchKeys.all });
    },
    onError: (err) => toast.show(err.message),
  });
}

/** Новый лид. Ответ сервера сразу кладём в кеш. */
export function useCreateLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LeadCreate) =>
      api<{ lead: TLeadDto }>('/api/v2/leads', { method: 'POST', body: input }).then((r) => r.lead),
    onSuccess: (lead) => {
      qc.setQueryData<TLeadDto[]>(leadKeys.list(), (old) => (old ? [lead, ...old] : [lead]));
      void qc.invalidateQueries({ queryKey: leadKeys.list() });
    },
    // «Такой номер уже есть» показывает само окно, остальное тостом.
    onError: (err) => {
      if (!duplicateOf(err)) toast.show(err.message);
    },
  });
}

export function useAddNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) =>
      api<{ items: IHistoryItem[] }>(`/api/v2/leads/${enc(id)}/notes`, {
        method: 'POST',
        body: { text },
      }).then((r) => r.items),
    onSuccess: (items, { id }) => {
      qc.setQueryData(leadKeys.history(id), items);
      void qc.invalidateQueries({ queryKey: leadKeys.list() });
    },
    onError: (err) => toast.show(err.message),
  });
}

export type TBulkInput =
  | { action: 'stage'; ids: string[]; stage: string }
  | { action: 'schedule'; ids: string[]; date: string; time?: string }
  | { action: 'delete'; ids: string[] }
  /** «Проверено»: снимает метку «найден нейросетью». */
  | { action: 'confirm'; ids: string[] };

/** Массовые действия. Каждое пишется в историю лидов на сервере. */
export function useBulk() {
  const qc = useQueryClient();
  const rollback = useRollback(qc);
  const again = useRef<(v: TBulkInput) => void>(() => {});
  const mutation = useMutation({
    mutationFn: (input: TBulkInput) =>
      api<{ ok: true; affected: number }>('/api/v2/leads/bulk', { method: 'POST', body: input }),
    onMutate: async (input) => {
      const prev = await snapshot(qc);
      const ids = new Set(input.ids);
      qc.setQueryData<TLeadDto[]>(leadKeys.list(), (old) => {
        if (!old) return old;
        if (input.action === 'delete') return old.filter((l) => !ids.has(l.id));
        if (input.action === 'confirm')
          return old.map((l) => {
            if (!ids.has(l.id)) return l;
            const { aiFound: _gone, ...extra } = l.extra;
            return { ...l, extra };
          });
        const patch: LeadPatch =
          input.action === 'stage'
            ? { stage: input.stage }
            : { nextDate: input.date, ...(input.time ? { nextTime: input.time } : {}) };
        return old.map((l) => (ids.has(l.id) ? applyPatch(l, patch) : l));
      });
      return { prev };
    },
    onError: (err, v, ctx) => rollback(err, ctx?.prev, () => again.current(v)),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: leadKeys.all });
      void qc.invalidateQueries({ queryKey: touchKeys.all });
    },
  });
  again.current = (v) => mutation.mutate(v);
  return mutation;
}
