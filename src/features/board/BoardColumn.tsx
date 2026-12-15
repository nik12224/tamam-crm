import { useDroppable } from '@dnd-kit/core';
import type { IBoardColumn } from './columns';
import { formatMoney } from './money';
import BoardCard from './BoardCard';
import s from './BoardColumn.module.scss';

interface IBoardColumnProps {
  column: IBoardColumn;
  /** Можно ли бросать карточки в колонку (по стадиям: да, по срокам: нет). */
  droppable: boolean;
  selecting: boolean;
  selectedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[], on: boolean) => void;
  onOpen: (id: string) => void;
}

/** Колонка доски: цветная точка, число лидов, сумма, галочка «выбрать всех» и карточки. */
export default function BoardColumn({
  column,
  droppable,
  selecting,
  selectedIds,
  onToggle,
  onToggleAll,
  onOpen,
}: IBoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id, disabled: !droppable });
  const ids = column.leads.map((l) => l.id);
  const allOn = ids.length > 0 && ids.every((id) => selectedIds.has(id));
  const money = formatMoney(column.sum);
  return (
    <section
      ref={setNodeRef}
      className={s.BoardColumn__col}
      data-over={isOver}
      aria-label={`${column.title}: ${column.leads.length}`}
    >
      <header className={s.BoardColumn__head}>
        {selecting && ids.length > 0 && (
          <input
            type="checkbox"
            className={s.BoardColumn__check}
            checked={allOn}
            aria-label={`Выбрать всех: ${column.title}`}
            onChange={() => onToggleAll(ids, !allOn)}
          />
        )}
        <i className={s.BoardColumn__dot} style={{ background: column.color }} />
        <h2 className={s.BoardColumn__title}>{column.title}</h2>
        <span className={s.BoardColumn__count}>{column.leads.length}</span>
        {money && <span className={s.BoardColumn__sum}>{money}</span>}
      </header>
      <div className={s.BoardColumn__list}>
        {column.leads.map((l) => (
          <BoardCard
            key={l.id}
            lead={l}
            draggable={droppable}
            selecting={selecting}
            selected={selectedIds.has(l.id)}
            onToggle={onToggle}
            onOpen={onOpen}
          />
        ))}
        {column.leads.length === 0 && <div className={s.BoardColumn__empty}>Пусто</div>}
      </div>
    </section>
  );
}
