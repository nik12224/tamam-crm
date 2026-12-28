import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import BoardCardView from '../features/board/BoardCardView';
import MousePointerSensor from '../features/board/MousePointerSensor';
import BoardColumn from '../features/board/BoardColumn';
import Funnel from '../features/board/Funnel';
import { dueColumns, stageColumns, type TBoardView } from '../features/board/columns';
import { formatMoney } from '../features/board/money';
import { holdLive } from '../features/live/hold';
import { matchLead } from '../features/leads/filter';
import { useLeads, usePatchLead } from '../features/leads/queries';
import { isOpen } from '../features/leads/step';
import { useOpenLead } from '../features/leads/useOpenLead';
import { useSelectMode } from '../features/leads/useSelectMode';
import SelectModeButton from '../features/leads/ui/SelectModeButton';
import BulkBar from '../features/leads/ui/BulkBar';
import { useFunnel } from '../features/stages/queries';
import { activeStages } from '../shared/config/stages';
import {
  TOUCH_DRAG_DELAY_MS,
  TOUCH_DRAG_TOLERANCE_PX,
  MOUSE_DRAG_DISTANCE_PX,
} from '../shared/config/ui';
import { ui } from '../shared/ui/Button';
import Icon from '../shared/ui/Icon';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import PageHeader from '../shared/ui/PageHeader';
import s from './BoardPage.module.scss';

/** Воронка: доска по стадиям (перетаскивание) или по срокам, сверху воронка стрелками с суммами. */
export default function BoardPage() {
  const { data, isPending, isError, error, refetch } = useLeads();
  const [params, setParams] = useSearchParams();
  const view: TBoardView = params.get('view') === 'due' ? 'due' : 'stages';
  const q = params.get('q') ?? '';
  const sel = useSelectMode();
  const selecting = sel.selecting;
  const [activeId, setActiveId] = useState<string | null>(null);
  const { open } = useOpenLead();
  const patch = usePatchLead();
  const stageList = useFunnel();

  const sensors = useSensors(
    // Мышь и палец разделены: палец берёт карточку только долгим нажатием, иначе свайп листает колонки
    useSensor(MousePointerSensor, { activationConstraint: { distance: MOUSE_DRAG_DISTANCE_PX } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_DRAG_DELAY_MS, tolerance: TOUCH_DRAG_TOLERANCE_PX },
    }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  const all = useMemo(() => data ?? [], [data]);
  const shown = useMemo(() => all.filter((l) => matchLead(l, q, stageList)), [all, q, stageList]);
  const stages = useMemo(() => stageColumns(shown, stageList), [shown, stageList]);
  const columns = useMemo(
    () => (view === 'stages' ? stages : dueColumns(shown)),
    [view, stages, shown],
  );
  // первые колонки доски: стадии в работе, без «Паузы» и «Отказа»
  const funnel = stages.slice(0, activeStages(stageList).length);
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
  // Пока карточку тащат, живое обновление ждёт, чтобы колонки не менялись под пальцем.
  const releaseLive = useRef<(() => void) | null>(null);
  const stopHold = () => {
    releaseLive.current?.();
    releaseLive.current = null;
  };
  useEffect(() => () => releaseLive.current?.(), []);
  const onStart = (e: DragStartEvent) => {
    stopHold();
    releaseLive.current = holdLive();
    setActiveId(String(e.active.id));
  };
  const onCancel = () => {
    setActiveId(null);
    stopHold();
  };
  const onEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const id = String(e.active.id);
    const to = stageList.find((st) => st.key === e.over?.id)?.key;
    const lead = all.find((l) => l.id === id);
    if (lead && to && lead.stage !== to) patch.mutate({ id, patch: { stage: to } });
    // пауза снимается после начала записи: отложенное обновление дождётся её конца
    stopHold();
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
        <Link
          to="/stages"
          className={`${ui.Button__btn} ${ui.Button__icon}`}
          aria-label="Настроить стадии"
          title="Настроить стадии"
        >
          <Icon name="sliders" size={18} />
        </Link>
        <SelectModeButton selecting={selecting} onToggle={sel.toggleSelecting} />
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
            onDragCancel={onCancel}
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
