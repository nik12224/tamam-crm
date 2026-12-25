import { useState, type FormEvent } from 'react';
import { PROJECT_LIMITS } from '../../../server/config/project';
import { currentStage, type ITask, type TTaskSide } from '../../../server/domain/project';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import DateChips from '../../leads/ui/DateChips';
import { useCreateTask, useDeleteTask, usePatchTask, useProjects } from '../queries';
import s from './Form.module.scss';

/** Что открыть: готовую задачу или новую (в проекте и на этапе, если они известны). */
export interface ITaskDraft {
  task?: ITask;
  projectId?: string | null;
  stageId?: string | null;
}
interface ITaskDialogProps {
  draft: ITaskDraft | null;
  onClose: () => void;
}

/** Окно задачи: что сделать, кто делает, срок, этап. */
export default function TaskDialog({ draft, onClose }: ITaskDialogProps) {
  return (
    <Modal
      open={draft !== null}
      onOpenChange={(o) => !o && onClose()}
      title={draft?.task ? 'Задача' : 'Новая задача'}
    >
      {draft && <TaskForm draft={draft} onClose={onClose} />}
    </Modal>
  );
}

function TaskForm({ draft, onClose }: { draft: ITaskDraft; onClose: () => void }) {
  const { task } = draft;
  const { data } = useProjects();
  const create = useCreateTask();
  const patch = usePatchTask();
  const remove = useDeleteTask();
  const [title, setTitle] = useState(task?.title ?? '');
  const [who, setWho] = useState<TTaskSide>(task?.who ?? 'me');
  const [due, setDue] = useState(task?.due ?? '');
  const [projectId, setProjectId] = useState(task?.projectId ?? draft.projectId ?? '');
  const project = data.items.find((p) => p.id === projectId) ?? null;
  const [stage, setStage] = useState(task?.stageId ?? draft.stageId ?? '');
  // выбрали другой проект: прежний этап ему чужой, берём текущий
  const stageId =
    project?.stages.find((x) => x.id === stage)?.id ??
    (project ? (currentStage(project) ?? project.stages.at(-1))?.id : undefined) ??
    '';
  const [tried, setTried] = useState(false);
  const empty = !title.trim();
  const busy = create.isPending || patch.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (empty || busy) return;
    const fields = {
      title: title.trim(),
      due,
      ...(project ? { who, stageId: stageId || null } : {}),
    };
    if (task) patch.mutate({ id: task.id, patch: fields }, { onSuccess: onClose });
    else create.mutate({ ...fields, projectId: projectId || null }, { onSuccess: onClose });
  };

  return (
    <form className={s.Form__form} onSubmit={submit} noValidate>
      <label className={s.Form__field}>
        <span>Что сделать</span>
        <textarea
          className={ui.Button__input}
          rows={2}
          maxLength={PROJECT_LIMITS.TASK}
          placeholder={
            who === 'client' && project ? 'Прислать логотип' : 'Например, показать дизайн меню'
          }
          aria-invalid={(tried && empty) || undefined}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {tried && empty && <span className={ui.Button__err}>Напишите, что сделать</span>}
      </label>
      {!task && !draft.projectId && (
        <label className={s.Form__field}>
          <span>Проект</span>
          <select
            className={ui.Button__input}
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">Без проекта</option>
            {data.items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {project && (
        <>
          <div className={s.Form__field}>
            <span>Кто делает</span>
            <div className={ui.Button__seg}>
              <button type="button" aria-pressed={who === 'me'} onClick={() => setWho('me')}>
                Я
              </button>
              <button
                type="button"
                aria-pressed={who === 'client'}
                onClick={() => setWho('client')}
              >
                {project.client || 'Клиент'}
              </button>
            </div>
          </div>
          <label className={s.Form__field}>
            <span>Этап</span>
            <select
              className={ui.Button__input}
              value={stageId}
              onChange={(e) => setStage(e.target.value)}
            >
              {project.stages.map((x, i) => (
                <option key={x.id} value={x.id}>
                  {i + 1}. {x.title}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <div className={s.Form__field}>
        <span>Когда (со сроком задача появится в «Сегодня»)</span>
        <DateChips date={due} onChange={setDue} />
        {due && (
          <div>
            <Button size="sm" variant="soft" onClick={() => setDue('')}>
              Убрать срок
            </Button>
          </div>
        )}
      </div>
      <div className={s.Form__actions}>
        {task && (
          <Button
            className={s.Form__left}
            variant="danger"
            loading={remove.isPending}
            onClick={() => remove.mutate(task.id, { onSuccess: onClose })}
          >
            Удалить
          </Button>
        )}
        <Button variant="soft" onClick={onClose}>
          Отмена
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {task ? 'Сохранить' : 'Добавить'}
        </Button>
      </div>
    </form>
  );
}
