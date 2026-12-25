import { useState } from 'react';
import type { IProject, IProjectStage } from '../../../server/domain/project';
import { isoOf } from '../../../shared/lib/date';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { currentStage, dayShort, dueLabel, rubles } from '../model';
import { usePatchPayment, usePatchTask, useStageReopen } from '../queries';
import CheckBox from '../ui/CheckBox';
import Pill from '../ui/Pill';
import type { ITaskDraft } from '../ui/TaskDialog';
import s from './ProjectPanel.module.scss';

interface IStagePathProps {
  project: IProject;
  onTask: (draft: ITaskDraft) => void;
}

/** Все этапы сверху вниз. Текущий открыт, остальные раскрываются нажатием. */
export default function StagePath({ project, onTask }: IStagePathProps) {
  const cur = currentStage(project);
  // что человек открыл или закрыл сам; остальное по умолчанию: открыт только текущий
  const [manual, setManual] = useState<Record<string, boolean>>({});
  return (
    <ol className={s.ProjectPanel__path}>
      {project.stages.map((stage, i) => {
        const state = stage.doneAt !== null ? 'done' : stage.id === cur?.id ? 'now' : 'ahead';
        const open = manual[stage.id] ?? state === 'now';
        return (
          <li key={stage.id} data-state={state}>
            <button
              type="button"
              className={s.ProjectPanel__stage}
              aria-expanded={open}
              onClick={() => setManual((m) => ({ ...m, [stage.id]: !open }))}
            >
              <i>{state === 'done' ? <Icon name="check" size={16} /> : i + 1}</i>
              <b>{stage.title}</b>
              {stage.doneAt !== null && <small>{dayShort(isoOf(new Date(stage.doneAt)))}</small>}
              <span data-open={open}>
                <Icon name="down" size={16} />
              </span>
            </button>
            {open && <StageBody project={project} stage={stage} onTask={onTask} />}
          </li>
        );
      })}
    </ol>
  );
}

function StageBody({ project, stage, onTask }: IStagePathProps & { stage: IProjectStage }) {
  const patchTask = usePatchTask();
  const patchPay = usePatchPayment();
  const reopen = useStageReopen();
  const client = project.client || 'клиент';
  const tasks = project.tasks.filter((t) => t.stageId === stage.id);
  const payments = project.payments.filter((x) => x.stageId === stage.id);
  return (
    <div className={s.ProjectPanel__stageBody}>
      {tasks.length + payments.length > 0 && (
        <div className={s.ProjectPanel__tasks}>
          {payments.map((x) => (
            <div key={x.id} className={s.ProjectPanel__task} data-done={x.paidAt !== null}>
              <CheckBox
                checked={x.paidAt !== null}
                label={`Получено: ${x.title}`}
                onChange={(paid) => patchPay.mutate({ id: x.id, patch: { paid } })}
              />
              <span className={s.ProjectPanel__taskText}>
                {x.title} {rubles(x.amount)}
              </span>
              <Pill tone="amber">{client}</Pill>
            </div>
          ))}
          {tasks.map((t) => {
            const due = t.doneAt === null ? dueLabel(t.due) : null;
            return (
              <div key={t.id} className={s.ProjectPanel__task} data-done={t.doneAt !== null}>
                <CheckBox
                  checked={t.doneAt !== null}
                  label={`Сделано: ${t.title}`}
                  onChange={(done) => patchTask.mutate({ id: t.id, patch: { done } })}
                />
                <button
                  type="button"
                  className={s.ProjectPanel__taskText}
                  onClick={() => onTask({ task: t })}
                >
                  {t.title}
                </button>
                {due && <Pill tone={due.tone}>{due.text}</Pill>}
                <Pill tone={t.who === 'me' ? 'teal' : 'amber'}>
                  {t.who === 'me' ? 'я' : client}
                </Pill>
              </div>
            );
          })}
        </div>
      )}
      {stage.goal && (
        <p className={s.ProjectPanel__goal}>
          <b>Готово, когда:</b> {stage.goal}
        </p>
      )}
      <div className={s.ProjectPanel__stageBtns}>
        <Button
          size="sm"
          variant="soft"
          onClick={() => onTask({ projectId: project.id, stageId: stage.id })}
        >
          <Icon name="plus" size={15} />
          Задача
        </Button>
        {stage.doneAt !== null && (
          <Button
            size="sm"
            variant="soft"
            loading={reopen.isPending}
            onClick={() => reopen.mutate({ id: project.id, stageId: stage.id })}
          >
            <Icon name="back" size={15} />
            Вернуться сюда
          </Button>
        )}
      </div>
    </div>
  );
}
