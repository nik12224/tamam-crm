import { useDraggable } from '@dnd-kit/core';
import type { TLeadDto } from '../../shared/api/types';
import BoardCardView from './BoardCardView';
import s from './BoardCard.module.scss';

interface IBoardCardProps {
  lead: TLeadDto;
  draggable: boolean;
  selecting: boolean;
  selected: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}

/** Карточка на доске: перетаскивается между колонками (мышь, палец с задержкой, клавиатура). */
export default function BoardCard({
  lead,
  draggable,
  selecting,
  selected,
  onToggle,
  onOpen,
}: IBoardCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: lead.id,
    disabled: !draggable,
  });
  return (
    <div
      ref={setNodeRef}
      className={s.BoardCard__root}
      data-dragging={isDragging}
      data-draggable={draggable}
      {...attributes}
      role="group"
      aria-label={lead.name || 'Без имени'}
      {...listeners}
    >
      <BoardCardView
        lead={lead}
        selecting={selecting}
        selected={selected}
        onToggle={() => onToggle(lead.id)}
        onOpen={() => onOpen(lead.id)}
      />
    </div>
  );
}
