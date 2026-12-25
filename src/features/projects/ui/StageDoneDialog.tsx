import { useEffect, useState } from 'react';
import type { IProject } from '../../../server/domain/project';
import { ROAD_MOVE_DELAY_MS } from '../../../shared/config/ui';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import Modal from '../../../shared/ui/Modal';
import DateChips from '../../leads/ui/DateChips';
import { currentStage, myTasks, unfinished } from '../model';
import { usePatchTask, useStageDone } from '../queries';
import form from './Form.module.scss';
import Road from './Road';
import s from './StageDoneDialog.module.scss';

interface IStageDoneDialogProps {
  project: IProject;
  /** Проект до нажатия «Этап готов»: с него дорога едет дальше. null: окно закрыто. */
  before: IProject | null;
  onClose: () => void;
}

/**
 * «Этап готов». Если на этапе что-то не закрыто, сначала предупреждает, но не запрещает.
 * Потом показывает, как точка едет дальше, и предлагает срок ближайшему делу.
 */
export default function StageDoneDialog({ project, before, onClose }: IStageDoneDialogProps) {
  const stage = before ? currentStage(before) : null;
  const moved = !!stage && project.stages.some((x) => x.id === stage.id && x.doneAt !== null);
  const finished = moved && !currentStage(project);
  return (
    <Modal
      open={before !== null}
      onOpenChange={(o) => !o && onClose()}
      title={!moved ? 'Закрыть этап?' : finished ? 'Проект закончен' : 'Этап готов'}
      size="sm"
    >
      {before && stage && !moved && (
        <Confirm project={before} stageId={stage.id} onClose={onClose} />
      )}
      {before && moved && <Moved before={before} after={project} onClose={onClose} />}
    </Modal>
  );
}

function Confirm({
  project,
  stageId,
  onClose,
}: {
  project: IProject;
  stageId: string;
  onClose: () => void;
}) {
  const done = useStageDone();
  const stage = project.stages.find((x) => x.id === stageId)!;
  const left = unfinished(project, stage);
  return (
    <div className={form.Form__form}>
      {left.length > 0 ? (
        <>
          <p>На этапе «{stage.title}» ещё не закрыто:</p>
          <ul className={form.Form__list}>
            {left.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <p className={form.Form__hint}>
            Можно идти дальше: незакрытое останется в проекте и не потеряется.
          </p>
        </>
      ) : (
        <p>
          «{stage.title}»: всё сделано{stage.goal ? `, ${stage.goal}` : ''}. Едем дальше?
        </p>
      )}
      <div className={form.Form__actions}>
        <Button variant="soft" onClick={onClose}>
          Подождать
        </Button>
        <Button
          variant="primary"
          loading={done.isPending}
          onClick={() => done.mutate({ id: project.id, stageId })}
        >
          {left.length > 0 ? 'Всё равно дальше' : 'Этап готов'}
        </Button>
      </div>
    </div>
  );
}

function Moved({
  before,
  after,
  onClose,
}: {
  before: IProject;
  after: IProject;
  onClose: () => void;
}) {
  // дорога сначала стоит как была и только потом едет: движение видно глазами
  const [go, setGo] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setGo(true), ROAD_MOVE_DELAY_MS);
    return () => window.clearTimeout(t);
  }, []);
  const patch = usePatchTask();
  const next = currentStage(after);
  const [taskId] = useState(() => myTasks(after)[0]?.id);
  const task = after.tasks.find((t) => t.id === taskId && t.doneAt === null);
  return (
    <div className={form.Form__form}>
      <div className={s.StageDoneDialog__ring} aria-hidden="true">
        <Icon name="check" size={40} />
      </div>
      <p className={s.StageDoneDialog__text}>
        {next ? `Дальше этап «${next.title}»` : 'Все этапы пройдены. Отличная работа!'}
      </p>
      <Road project={go ? after : before} />
      {task && (
        <div className={s.StageDoneDialog__next}>
          <small>Дальше, мой ход</small>
          <b>{task.title}</b>
          <DateChips
            date={task.due}
            onChange={(due) => patch.mutate({ id: task.id, patch: { due } })}
          />
        </div>
      )}
      <Button variant="primary" onClick={onClose}>
        Хорошо
      </Button>
    </div>
  );
}
