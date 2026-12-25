import { useCallback } from 'react';
import type { ITask } from '../../server/domain/project';
import { toast } from '../../shared/ui/toast';
import { usePatchTask } from './queries';

/** Закрыть дело галочкой из списка. Строка пропадает, поэтому даём «Вернуть». */
export function useCloseTask() {
  const { mutate } = usePatchTask();
  return useCallback(
    (task: ITask, done: boolean) => {
      mutate({ id: task.id, patch: { done } });
      if (done)
        toast.show(`Сделано: ${task.title}`, {
          label: 'Вернуть',
          run: () => mutate({ id: task.id, patch: { done: false } }),
        });
    },
    [mutate],
  );
}
