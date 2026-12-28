import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { IProject, IProjectHistoryItem, ITask } from '../../server/domain/project';
import type {
  TPaymentCreateInput,
  TPaymentPatchInput,
  TProjectCardInput,
  TProjectCreateInput,
  TProjectPatchInput,
  TStageInput,
  TTaskCreateInput,
  TTaskPatchInput,
} from '../../server/validation/project';
import { api } from '../../shared/api/client';
import { ApiError } from '../../shared/api/errors';
import { toast } from '../../shared/ui/toast';
import { leadKeys } from '../leads/queries';

export interface IProjectsData {
  items: IProject[];
  /** Задачи без проекта. */
  tasks: ITask[];
}

export const projectKeys = {
  all: ['projects'] as const,
  list: () => [...projectKeys.all, 'list'] as const,
  history: (id: string) => [...projectKeys.all, 'history', id] as const,
};
const URL = '/api/v2/projects';
const EMPTY: IProjectsData = { items: [], tasks: [] };

export function useProjects() {
  const q = useQuery({
    queryKey: projectKeys.list(),
    queryFn: ({ signal }) => api<IProjectsData>(URL, { signal }),
  });
  return { ...q, data: q.data ?? EMPTY };
}

export function useProjectHistory(id: string) {
  return useQuery({
    queryKey: projectKeys.history(id),
    queryFn: ({ signal }) =>
      api<{ items: IProjectHistoryItem[] }>(`${URL}/${id}/history`, { signal }).then(
        (r) => r.items,
      ),
  });
}

const edit = (qc: QueryClient, fn: (d: IProjectsData) => IProjectsData) =>
  qc.setQueryData<IProjectsData>(projectKeys.list(), (d) => fn(d ?? EMPTY));

const gotMoney = (p: IProject | undefined): boolean => !!p?.payments.some((x) => x.paidAt !== null);

/** Сервер прислал проект целиком: кладём его в кеш, новый ставим первым. */
function putProject(qc: QueryClient, p: IProject) {
  edit(qc, (d) => ({
    ...d,
    items: d.items.some((x) => x.id === p.id)
      ? d.items.map((x) => (x.id === p.id ? p : x))
      : [p, ...d.items],
  }));
  void qc.invalidateQueries({ queryKey: projectKeys.history(p.id) });
}

interface IAnswer {
  project: IProject | null;
  task?: ITask;
}

/** По деньгам проекта сервер решает, лид это или клиент: перечитываем лидов и говорим словами. */
function syncLead(qc: QueryClient, before: IProject | undefined, after: IProject) {
  const same =
    before?.leadId === after.leadId &&
    gotMoney(before) === gotMoney(after) &&
    before.payments.length === after.payments.length;
  if (same) return;
  void qc.invalidateQueries({ queryKey: leadKeys.all });
  if (after.leadId && !gotMoney(before) && gotMoney(after))
    toast.show('Первая оплата получена: лид теперь в «Клиентах»');
}
const projectIn = (d: IProjectsData | undefined, id: string) => d?.items.find((p) => p.id === id);

/** Общий вид записи: отправить, положить ответ в кеш, при ошибке сказать словами. */
function useSend<V>(
  send: (v: V) => Promise<IAnswer>,
  after?: (qc: QueryClient, v: V, a: IAnswer) => void,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (a, v) => {
      if (a.project) {
        const before = projectIn(qc.getQueryData(projectKeys.list()), a.project.id);
        putProject(qc, a.project);
        syncLead(qc, before, a.project);
      }
      after?.(qc, v, a);
    },
    onError: (err: Error) => toast.show(err.message),
  });
}

export const useCreateProject = () =>
  useSend((body: TProjectCreateInput) => api<IAnswer>(URL, { method: 'POST', body }));

export const usePatchProject = () =>
  useSend(({ id, patch }: { id: string; patch: TProjectPatchInput }) =>
    api<IAnswer>(`${URL}/${id}`, { method: 'PATCH', body: patch }),
  );

/** Заметка на сервере, если её изменили, пока человек писал свою. Другая ошибка: null. */
export const changedNote = (err: unknown): string | null =>
  err instanceof ApiError && err.code === 'note_changed'
    ? (err.details as { note: string }).note
    : null;

/** Заметка правится на месте, поэтому ошибку показывает сам блок, а не всплывающее уведомление. */
export function useSaveNote(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Required<Pick<TProjectCardInput, 'note' | 'noteWas'>>) =>
      api<{ project: IProject }>(`${URL}/${id}`, { method: 'PATCH', body }),
    onSuccess: (a) => putProject(qc, a.project),
    onError: (err) => {
      const note = changedNote(err);
      if (note !== null)
        edit(qc, (d) => ({
          ...d,
          items: d.items.map((p) => (p.id === id ? { ...p, note } : p)),
        }));
    },
  });
}

export const useDeleteProject = () =>
  useSend(
    (id: string) =>
      api<{ ok: true }>(`${URL}/${id}`, { method: 'DELETE' }).then(() => ({ project: null })),
    (qc, id) => {
      edit(qc, (d) => ({ ...d, items: d.items.filter((p) => p.id !== id) }));
      void qc.invalidateQueries({ queryKey: leadKeys.all });
    },
  );

export const useStageDone = () =>
  useSend(({ id, stageId }: { id: string; stageId: string }) =>
    api<IAnswer>(`${URL}/${id}/stage-done`, { method: 'POST', body: { stageId } }),
  );

export const useStageReopen = () =>
  useSend(({ id, stageId }: { id: string; stageId: string }) =>
    api<IAnswer>(`${URL}/${id}/stage-reopen`, { method: 'POST', body: { stageId } }),
  );

export const useSaveStages = () =>
  useSend(({ id, stages }: { id: string; stages: TStageInput[] }) =>
    api<IAnswer>(`${URL}/${id}/stages`, { method: 'PUT', body: { stages } }),
  );

const putTask = (qc: QueryClient, task: ITask) =>
  edit(qc, (d) => ({
    ...d,
    tasks: d.tasks.some((t) => t.id === task.id)
      ? d.tasks.map((t) => (t.id === task.id ? task : t))
      : [...d.tasks, task],
  }));

export const useCreateTask = () =>
  useSend(
    (body: TTaskCreateInput) => api<IAnswer>('/api/v2/tasks', { method: 'POST', body }),
    (qc, _v, a) => {
      if (!a.project && a.task) putTask(qc, a.task);
    },
  );

export const useDeleteTask = () =>
  useSend(
    (id: string) => api<IAnswer>(`/api/v2/tasks/${id}`, { method: 'DELETE' }),
    (qc, id) => edit(qc, (d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) })),
  );

export const useCreatePayment = () =>
  useSend(({ id, input }: { id: string; input: TPaymentCreateInput }) =>
    api<IAnswer>(`${URL}/${id}/payments`, { method: 'POST', body: input }),
  );

export const useDeletePayment = () =>
  useSend((id: string) => api<IAnswer>(`/api/v2/payments/${id}`, { method: 'DELETE' }));

/** Галочки отвечают сразу: правим кеш до ответа сервера, при ошибке возвращаем как было. */
function useOptimistic<V>(
  send: (v: V) => Promise<IAnswer>,
  local: (d: IProjectsData, v: V) => IProjectsData,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: send,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: projectKeys.list() });
      const prev = qc.getQueryData<IProjectsData>(projectKeys.list());
      edit(qc, (d) => local(d, v));
      return { prev };
    },
    onSuccess: (a, _v, ctx) => {
      if (a.project) {
        putProject(qc, a.project);
        syncLead(qc, projectIn(ctx.prev, a.project.id), a.project);
      } else if (a.task) putTask(qc, a.task);
    },
    onError: (err: Error, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(projectKeys.list(), ctx.prev);
      toast.show(err.message);
    },
  });
}

export const usePatchTask = () =>
  useOptimistic(
    ({ id, patch }: { id: string; patch: TTaskPatchInput }) =>
      api<IAnswer>(`/api/v2/tasks/${id}`, { method: 'PATCH', body: patch }),
    (d, { id, patch }) => {
      const { done, ...rest } = patch;
      const fix = (t: ITask): ITask =>
        t.id === id
          ? { ...t, ...rest, ...(done === undefined ? {} : { doneAt: done ? Date.now() : null }) }
          : t;
      return {
        items: d.items.map((p) =>
          p.tasks.some((t) => t.id === id) ? { ...p, tasks: p.tasks.map(fix) } : p,
        ),
        tasks: d.tasks.map(fix),
      };
    },
  );

export const usePatchPayment = () =>
  useOptimistic(
    ({ id, patch }: { id: string; patch: TPaymentPatchInput }) =>
      api<IAnswer>(`/api/v2/payments/${id}`, { method: 'PATCH', body: patch }),
    (d, { id, patch }) => {
      const { paid, ...rest } = patch;
      return {
        ...d,
        items: d.items.map((p) => ({
          ...p,
          payments: p.payments.map((x) =>
            x.id === id
              ? {
                  ...x,
                  ...rest,
                  ...(paid === undefined ? {} : { paidAt: paid ? Date.now() : null }),
                }
              : x,
          ),
        })),
      };
    },
  );
