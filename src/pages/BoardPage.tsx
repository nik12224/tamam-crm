import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import BoardCardView from '../features/board/BoardCardView';
import BoardColumn from '../features/board/BoardColumn';
import Funnel from '../features/board/Funnel';
import { dueColumns, stageColumns, type TBoardView } from '../features/board/columns';
import { formatMoney } from '../features/board/money';
import { matchLead } from '../features/leads/filter';
import { useLeads, usePatchLead } from '../features/leads/queries';
import { isOpen } from '../features/leads/step';
import { useOpenLead } from '../features/leads/useOpenLead';
import { useSelection } from '../features/leads/useSelection';
import BulkBar from '../features/leads/ui/BulkBar';
import type { TStage } from '../shared/api/types';
import { ACTIVE_STAGES, STAGES } from '../shared/config/stages';
import {
  TOUCH_DRAG_DELAY_MS,
  TOUCH_DRAG_TOLERANCE_PX,
  MOUSE_DRAG_DISTANCE_PX,
} from '../shared/config/ui';
import Button, { ui } from '../shared/ui/Button';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import PageHeader from '../shared/ui/PageHeader';
import s from './BoardPage.module.scss';

const isStage = (v: unknown): v is TStage =>
  typeof v === 'string' && (STAGES as readonly string[]).includes(v);

/** Воронка: доска по стадиям (перетаскивание) или по срокам, сверху воронка стрелками с суммами. */
export default function BoardPage() {
  const { data, isPending, isError, error, refetch } = useLeads();
  const [params, setParams] = useSearchParams();
  const view: TBoardView = params.get('view') === 'due' ? 'due' : 'stages';
  const q = params.get('q') ?? '';
  const sel = useSelection();
  const [selecting, setSelecting] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const { open } = useOpenLead();
  const patch = usePatchLead();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: MOUSE_DRAG_DISTANCE_PX } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_DRAG_DELAY_MS, tolerance: TOUCH_DRAG_TOLERANCE_PX },
    }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  const all = useMemo(() => data ?? [], [data]);
  const shown = useMemo(() => all.filter((l) => matchLead(l, q)), [all, q]);
  const stages = useMemo(() => stageColumns(shown), [shown]);
  const columns = useMemo(
    () => (view === 'stages' ? stages : dueColumns(shown)),
    [view, stages, shown],
  );
  const funnel = useMemo(
    () => stages.filter((c) => (ACTIVE_STAGES as readonly string[]).includes(c.id)),
    [stages],
  );
  const openCount = shown.filter(isOpen).length;
  const openSum = funnel.reduce((n, c) => n + c.sum, 0);
  const active = activeId ? all.find((l) => l.id === activeId) : undefined;

  const setView = (v: TBoardView) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v === 'due') n.set('view', 'due');
        else n.delete('view');
        return n;
      },
      { replace: true },
    );
  const toggleSelecting = () => {
    if (selecting) sel.clear();
    setSelecting(!selecting);
  };
  const onStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const id = String(e.active.id);
    const to = e.over?.id;
    const lead = all.find((l) => l.id === id);
    if (lead && isStage(to) && lead.stage !== to) patch.mutate({ id, patch: { stage: to } });
  };

  const sub = `${openCount} активных${openSum > 0 ? ` · в работе ${formatMoney(openSum)}` : ''}`;
  return (
    <>
      <PageHeader title="Воронка" sub={isPending ? undefined : sub}>
        <div className={ui.Button__seg} role="group" aria-label="Вид доски">
          <button type="button" aria-pressed={view === 'stages'} onClick={() => setView('stages')}>
            По стадиям
          </button>
          <button type="button" aria-pressed={view === 'due'} onClick={() => setView('due')}>
            По срокам
          </button>
        </div>
        <Button
          size="sm"
          variant={selecting ? 'primary' : 'soft'}
          aria-pressed={selecting}
          onClick={toggleSelecting}
        >
          Выбрать
        </Button>
      </PageHeader>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Message
          title="Не получилось загрузить лидов"
          action={{ label: 'Повторить', onClick: () => void refetch() }}
        >
          {error.message}
        </Message>
      ) : all.length === 0 ? (
        <Message title="Лидов пока нет">Добавьте первого кнопкой «Новый лид».</Message>
      ) : (
        <>
          <Funnel columns={funnel} />
          <DndContext
            sensors={sensors}
            collisionDetection={pointerWithin}
            onDragStart={onStart}
            onDragEnd={onEnd}
            onDragCancel={() => setActiveId(null)}
          >
            <div className={s.BoardPage__scroll}>
              {columns.map((c) => (
                <BoardColumn
                  key={c.id}
                  column={c}
                  droppable={view === 'stages'}
                  selecting={selecting}
                  selectedIds={sel.ids}
                  onToggle={sel.toggle}
                  onToggleAll={sel.setMany}
                  onOpen={open}
                />
              ))}
            </div>
            <DragOverlay>{active ? <BoardCardView lead={active} /> : null}</DragOverlay>
          </DndContext>
          <BulkBar ids={sel.ids} onClear={sel.clear} />
        </>
      )}
    </>
  );
}
