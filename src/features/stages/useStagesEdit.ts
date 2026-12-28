import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router';
import type { IFunnelState } from '../../server/domain/funnel';
import { ApiError } from '../../shared/api/errors';
import { toast } from '../../shared/ui/toast';
import { sameStages, wrongStage, type IStagesDraft } from './draft';
import { useSaveStages } from './queries';

/** Правка стадий до «Сохранить». Уйти с экрана с несохранённым молча нельзя. */
export function useStagesEdit(saved: IFunnelState) {
  const save = useSaveStages();
  /** was: какую версию стадий правим. Пока правок нет, показываем свежие. */
  const [draft, setDraft] = useState<(IStagesDraft & { was: number }) | null>(null);
  const [open, setOpen] = useState('');

  const current: IStagesDraft = draft ?? { stages: saved.stages, moves: {} };
  const dirty = draft !== null && !sameStages(draft.stages, saved.stages);
  const wrong = wrongStage(current.stages);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );

  // сохранили или отказались от правок: идём туда, куда человек и собирался
  useEffect(() => {
    if (!dirty && blocker.state === 'blocked') blocker.proceed();
  }, [dirty, blocker]);

  // закрывают или обновляют страницу: спросит сам браузер
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty]);

  const stop = () => {
    setDraft(null);
    setOpen('');
    save.reset();
  };
  const stay = () => {
    if (blocker.state === 'blocked') blocker.reset();
  };

  return {
    ...current,
    dirty,
    wrong,
    /** Раскрытая стадия. */
    open,
    setOpen,
    saving: save.isPending,
    error: save.error?.message ?? '',
    /** Пока правили, стадии поменяли в другом месте. */
    conflict: save.error instanceof ApiError && save.error.code === 'stages_changed',
    asking: dirty && blocker.state === 'blocked',
    change: (fn: (d: IStagesDraft) => IStagesDraft) =>
      setDraft((d) => {
        const from = d ?? { ...current, was: saved.updated };
        return { ...from, ...fn(from) };
      }),
    save: () => {
      if (!draft || save.isPending) return;
      if (wrong) {
        stay();
        setOpen(wrong.key);
        return;
      }
      save.mutate(
        { stages: [...draft.stages], moves: draft.moves, was: draft.was },
        {
          onSuccess: () => {
            stop();
            toast.show('Сохранено. Новые стадии уже в воронке, у лидов, в боте и у нейросети');
          },
          onError: stay,
        },
      );
    },
    stop,
    stay,
  };
}

export type TStagesEdit = ReturnType<typeof useStagesEdit>;
