import * as Accordion from '@radix-ui/react-accordion';
import { useMemo, useState, type CSSProperties } from 'react';
import {
  activeStages,
  closedStages,
  DEFAULT_FUNNEL,
  FUNNEL_LIMITS,
  stageBefore,
  type IFunnelStage,
  type IFunnelState,
} from '../../../server/domain/funnel';
import type { TLeadDto } from '../../../shared/api/types';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import Modal from '../../../shared/ui/Modal';
import { toast } from '../../../shared/ui/toast';
import {
  addStage,
  newStage,
  patchStage,
  removeStage,
  resetStages,
  sameStages,
  shiftStage,
  stageCounts,
} from '../draft';
import { useStagesEdit } from '../useStagesEdit';
import StageMoveDialog from './StageMoveDialog';
import StageRow from './StageRow';
import s from './Stages.module.scss';

/** Редактор стадий: сверху видно, какой станет воронка, в CRM всё меняется после «Сохранить». */
export default function StagesEditor({
  saved,
  leads,
}: {
  saved: IFunnelState;
  leads: readonly TLeadDto[];
}) {
  const edit = useStagesEdit(saved);
  const [removing, setRemoving] = useState<IFunnelStage | null>(null);
  const { stages, moves } = edit;
  const counts = useMemo(() => stageCounts(leads, moves), [leads, moves]);
  const countOf = (key: string) => counts.get(key) ?? 0;
  const active = activeStages(stages);
  const full = active.length >= FUNNEL_LIMITS.ACTIVE;

  const remove = (stage: IFunnelStage, to: string) => {
    edit.change((d) => removeStage(d, stage.key, to));
    edit.setOpen('');
    setRemoving(null);
  };
  const askRemove = (stage: IFunnelStage) => {
    if (countOf(stage.key) > 0) return setRemoving(stage);
    const rest = stages.filter((x) => x.key !== stage.key);
    remove(stage, stageBefore(stage.key, stages, rest));
  };
  const add = () => {
    const stage = newStage();
    edit.change((d) => addStage(d, stage));
    edit.setOpen(stage.key);
  };
  const reset = () => {
    edit.change(() => resetStages(saved.stages));
    edit.setOpen('');
    toast.show('Стадии как были сначала. Чтобы они появились в CRM, нажмите «Сохранить»');
  };

  const rows = (list: readonly IFunnelStage[]) => (
    <div className={s.Stages__list}>
      {list.map((stage) => (
        <StageRow
          key={stage.key}
          stage={stage}
          stages={stages}
          count={countOf(stage.key)}
          onChange={(patch) => edit.change((d) => patchStage(d, stage.key, patch))}
          onShift={(by) => edit.change((d) => shiftStage(d, stage.key, by))}
          onRemove={() => askRemove(stage)}
        />
      ))}
    </div>
  );

  const status = edit.error
    ? edit.error
    : edit.wrong
      ? 'Проверьте название стадии'
      : edit.dirty
        ? 'Есть несохранённые изменения'
        : 'Изменений нет';

  return (
    <div className={s.Stages__editor}>
      <ol className={s.Stages__preview} aria-label="Так будет выглядеть воронка">
        {active.map((x) => (
          <li key={x.key} style={{ '--stage': x.color } as CSSProperties}>
            <b>{countOf(x.key)}</b>
            <span>{x.name.trim() || 'Без названия'}</span>
          </li>
        ))}
      </ol>

      <Accordion.Root type="single" collapsible value={edit.open} onValueChange={edit.setOpen}>
        <h2 className={s.Stages__title}>В работе</h2>
        {rows(active)}
        <button type="button" className={s.Stages__add} disabled={full} onClick={add}>
          {full ? (
            `Больше ${FUNNEL_LIMITS.ACTIVE} стадий нельзя`
          ) : (
            <>
              <Icon name="plus" size={18} />
              Добавить стадию
            </>
          )}
        </button>
        <h2 className={s.Stages__title}>Вне воронки</h2>
        {rows(closedStages(stages))}
      </Accordion.Root>
      {!sameStages(stages, DEFAULT_FUNNEL) && (
        <button type="button" className={s.Stages__reset} onClick={reset}>
          Вернуть стадии как были сначала
        </button>
      )}

      <div className={s.Stages__foot}>
        <p role="status" data-error={!!edit.error || !!edit.wrong || undefined}>
          {status}
        </p>
        <Button variant="soft" disabled={!edit.dirty || edit.saving} onClick={edit.stop}>
          {edit.conflict ? 'Взять свежие' : 'Отменить'}
        </Button>
        <Button
          variant="primary"
          disabled={!edit.dirty || !!edit.wrong || edit.conflict}
          loading={edit.saving}
          onClick={edit.save}
        >
          Сохранить
        </Button>
      </div>

      {removing && (
        <StageMoveDialog
          stage={removing}
          stages={stages}
          count={countOf(removing.key)}
          onMove={(to) => remove(removing, to)}
          onClose={() => setRemoving(null)}
        />
      )}
      <Modal
        open={edit.asking}
        onOpenChange={(o) => !o && edit.stay()}
        title="Сохранить изменения?"
        size="sm"
      >
        <div className={s.Stages__dialog}>
          <p>Вы поменяли стадии, но не сохранили.</p>
          <div className={s.Stages__dialogActions}>
            <Button variant="soft" disabled={edit.saving} onClick={edit.stop}>
              Не сохранять
            </Button>
            <Button variant="primary" loading={edit.saving} onClick={edit.save}>
              Сохранить
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
