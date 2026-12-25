import { useState, type FormEvent } from 'react';
import { PROJECT_LIMITS } from '../../../server/config/project';
import {
  currentStage,
  PHASE_LABELS,
  PHASES,
  type IProject,
  type TPhase,
} from '../../../server/domain/project';
import Button, { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import Modal from '../../../shared/ui/Modal';
import { useSaveStages } from '../queries';
import s from './Form.module.scss';

interface IStagesDialogProps {
  project: IProject;
  open: boolean;
  onClose: () => void;
}
interface IDraftStage {
  /** Ключ строки: у новых этапов номера ещё нет. */
  key: string;
  id?: string;
  title: string;
  phase: TPhase;
  goal: string;
}

/** Окно «Этапы проекта»: переименовать, переставить, добавить, убрать. Меняется только этот проект. */
export default function StagesDialog({ project, open, onClose }: IStagesDialogProps) {
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Этапы проекта">
      <StagesForm project={project} onClose={onClose} />
    </Modal>
  );
}

function StagesForm({ project, onClose }: { project: IProject; onClose: () => void }) {
  const save = useSaveStages();
  const cur = currentStage(project)?.id;
  const [list, setList] = useState<IDraftStage[]>(() =>
    project.stages.map(({ id, title, phase, goal }) => ({ key: id, id, title, phase, goal })),
  );
  const put = (i: number, patch: Partial<IDraftStage>) =>
    setList((l) => l.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const swap = (i: number, to: number) =>
    setList((l) => {
      const next = [...l];
      [next[i], next[to]] = [next[to]!, next[i]!];
      return next;
    });
  const bad = list.some((x) => !x.title.trim());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (bad || save.isPending) return;
    const stages = list.map(({ id, title, phase, goal }) => ({
      ...(id ? { id } : {}),
      title: title.trim(),
      phase,
      goal: goal.trim(),
    }));
    save.mutate({ id: project.id, stages }, { onSuccess: onClose });
  };

  return (
    <form className={s.Form__form} onSubmit={submit} noValidate>
      <p className={s.Form__hint}>
        Задачи и оплаты убранного этапа переедут на соседний, ничего не пропадёт.
      </p>
      {list.map((x, i) => (
        <div key={x.key} className={s.Form__stage} data-now={(x.id && x.id === cur) || undefined}>
          <div className={s.Form__stageTop}>
            <b>
              Этап {i + 1}
              {x.id && x.id === cur ? ', сейчас' : ''}
            </b>
            <Button
              icon
              size="sm"
              variant="soft"
              aria-label={`Выше: ${x.title}`}
              disabled={i === 0}
              onClick={() => swap(i, i - 1)}
            >
              ↑
            </Button>
            <Button
              icon
              size="sm"
              variant="soft"
              aria-label={`Ниже: ${x.title}`}
              disabled={i === list.length - 1}
              onClick={() => swap(i, i + 1)}
            >
              ↓
            </Button>
            <Button
              icon
              size="sm"
              variant="danger"
              aria-label={`Убрать этап: ${x.title}`}
              disabled={list.length === 1}
              onClick={() => setList((l) => l.filter((_, n) => n !== i))}
            >
              <Icon name="trash" size={16} />
            </Button>
          </div>
          <input
            className={ui.Button__input}
            aria-label={`Название этапа ${i + 1}`}
            placeholder="Название этапа"
            maxLength={PROJECT_LIMITS.TITLE}
            aria-invalid={!x.title.trim() || undefined}
            value={x.title}
            onChange={(e) => put(i, { title: e.target.value })}
          />
          <div className={s.Form__row}>
            <select
              className={ui.Button__input}
              aria-label={`Часть дороги для этапа ${i + 1}`}
              value={x.phase}
              onChange={(e) => put(i, { phase: e.target.value as TPhase })}
            >
              {PHASES.map((p) => (
                <option key={p} value={p}>
                  {PHASE_LABELS[p]}
                </option>
              ))}
            </select>
            <input
              className={ui.Button__input}
              aria-label={`Готово, когда, для этапа ${i + 1}`}
              placeholder="Готово, когда…"
              maxLength={PROJECT_LIMITS.GOAL}
              value={x.goal}
              onChange={(e) => put(i, { goal: e.target.value })}
            />
          </div>
        </div>
      ))}
      <Button
        disabled={list.length >= PROJECT_LIMITS.STAGES}
        onClick={() =>
          setList((l) => [
            ...l,
            { key: crypto.randomUUID(), title: '', phase: l.at(-1)?.phase ?? 'work', goal: '' },
          ])
        }
      >
        <Icon name="plus" size={16} />
        Этап
      </Button>
      <div className={s.Form__actions}>
        <Button variant="soft" onClick={onClose}>
          Отмена
        </Button>
        <Button type="submit" variant="primary" disabled={bad} loading={save.isPending}>
          Сохранить
        </Button>
      </div>
    </form>
  );
}
