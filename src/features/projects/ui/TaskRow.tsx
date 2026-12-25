import type { ITaskRow } from '../model';
import { dueLabel } from '../model';
import { useCloseTask } from '../useCloseTask';
import CheckBox from './CheckBox';
import Pill from './Pill';
import s from './TaskRow.module.scss';

interface ITaskRowProps {
  row: ITaskRow;
  onOpen: (row: ITaskRow) => void;
}

/** Строка дела в общих списках: галочка, что сделать, чей проект, срок. */
export default function TaskRow({ row, onOpen }: ITaskRowProps) {
  const close = useCloseTask();
  const { task, project } = row;
  const due = dueLabel(task.due);
  return (
    <div className={s.TaskRow__row}>
      <CheckBox
        checked={task.doneAt !== null}
        label={`Сделано: ${task.title}`}
        onChange={(done) => close(task, done)}
      />
      <button type="button" className={s.TaskRow__body} onClick={() => onOpen(row)}>
        <span className={s.TaskRow__text}>
          <b>{task.title}</b>
          <small>{project ? project.name : 'Без проекта'}</small>
        </span>
        {due && <Pill tone={due.tone}>{due.text}</Pill>}
      </button>
    </div>
  );
}
