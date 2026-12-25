import type { ITaskRow } from '../model';
import TaskRow from './TaskRow';
import s from './TaskGroup.module.scss';

interface ITaskGroupProps {
  title: string;
  rows: ITaskRow[];
  onOpen: (row: ITaskRow) => void;
  /** Красная точка: эти дела нужно делать сейчас. */
  hot?: boolean;
}

/** Группа дел с заголовком и числом. Пустую не рисуем. */
export default function TaskGroup({ title, rows, onOpen, hot }: ITaskGroupProps) {
  if (rows.length === 0) return null;
  return (
    <section className={s.TaskGroup__box} aria-label={title}>
      <h2>
        {hot && <i />}
        {title} · {rows.length}
      </h2>
      <div className={s.TaskGroup__card}>
        {rows.map((r) => (
          <TaskRow key={r.task.id} row={r} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}
