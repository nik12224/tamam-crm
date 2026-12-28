import { renewalLine, renewalPill, type IRenewalRow } from '../renewals';
import Button from '../../../shared/ui/Button';
import { useRenewAction } from '../useRenewals';
import Pill from './Pill';
import group from './TaskGroup.module.scss';
import s from './RenewalList.module.scss';

interface IRenewalListProps {
  title: string;
  rows: IRenewalRow[];
  onOpen: (row: IRenewalRow) => void;
  /** Красная точка: срок уже прошёл. */
  hot?: boolean;
}

/** Группа продлений: что, чей проект, до какого числа и кнопка «Продлил». Пустую не рисуем. */
export default function RenewalList({ title, rows, onOpen, hot }: IRenewalListProps) {
  const { run, pendingId } = useRenewAction();
  if (rows.length === 0) return null;
  return (
    <section className={group.TaskGroup__box} aria-label={title}>
      <h2>
        {hot && <i />}
        {title} · {rows.length}
      </h2>
      <div className={group.TaskGroup__card}>
        {rows.map((row) => {
          const { renewal, project } = row;
          const pill = renewalPill(renewal);
          return (
            <div key={renewal.id} className={s.RenewalList__row}>
              <button type="button" className={s.RenewalList__body} onClick={() => onOpen(row)}>
                <b>{renewal.title}</b>
                <small>
                  {project ? project.name : 'Моя подписка'} · {renewalLine(renewal)}
                </small>
                <Pill tone={pill.tone}>{pill.text}</Pill>
              </button>
              <Button
                size="sm"
                loading={pendingId === renewal.id}
                aria-label={`Продлил: ${renewal.title}`}
                onClick={() => run(renewal)}
              >
                Продлил
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
