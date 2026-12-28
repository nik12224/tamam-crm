import type { TLeadDto } from '../../shared/api/types';
import { addDaysIso, todayIso } from '../../shared/lib/date';
import { DAYS_PER_WEEK } from '../../shared/config/time';
import { STAGES, STAGE_COLORS, STAGE_SHORT } from '../../shared/config/stages';
import { dueKey, isOpen, stepState } from '../leads/step';
import { parseAmount } from './money';

export interface IBoardColumn {
  id: string;
  title: string;
  color: string;
  leads: TLeadDto[];
  /** Сумма сделок в колонке, ₽. */
  sum: number;
}

export type TBoardView = 'stages' | 'due';
export type TDueId = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'none';

const byDue = (a: TLeadDto, b: TLeadDto): number => dueKey(a).localeCompare(dueKey(b));

export const leadAmount = (l: TLeadDto): number => parseAmount(l.amount);

const makeColumn = (id: string, title: string, color: string, leads: TLeadDto[]): IBoardColumn => {
  const sorted = [...leads].sort(byDue);
  return { id, title, color, leads: sorted, sum: sorted.reduce((n, l) => n + leadAmount(l), 0) };
};

/** Колонки по стадиям: все 8 в порядке воронки, срочные шаги выше. Клиентов ведём в проектах. */
export function stageColumns(leads: readonly TLeadDto[]): IBoardColumn[] {
  return STAGES.map((st) =>
    makeColumn(
      st,
      STAGE_SHORT[st],
      STAGE_COLORS[st],
      leads.filter((l) => l.stage === st && !l.client),
    ),
  );
}

const DUE_META: [TDueId, string, string][] = [
  ['overdue', 'Просрочено', '#F87171'],
  ['today', 'Сегодня', '#14B8C4'],
  ['tomorrow', 'Завтра', '#60A5FA'],
  ['week', 'На неделе', '#A78BFA'],
  ['later', 'Позже', '#94A3B8'],
  ['none', 'Без шага', '#F59E0B'],
];

/** В какую колонку «по срокам» попадает шаг лида. */
export function dueBucket(l: TLeadDto, now = new Date()): TDueId {
  const state = stepState(l, now);
  if (state === 'none') return 'none';
  if (state === 'overdue') return 'overdue';
  if (state === 'today') return 'today';
  const t = todayIso(now);
  if (l.nextDate === addDaysIso(t, 1)) return 'tomorrow';
  return l.nextDate <= addDaysIso(t, DAYS_PER_WEEK) ? 'week' : 'later';
}

/** Колонки по срокам: только открытые лиды (без Паузы, Отказа и клиентов). */
export function dueColumns(leads: readonly TLeadDto[], now = new Date()): IBoardColumn[] {
  const open = leads.filter(isOpen);
  return DUE_META.map(([id, title, color]) =>
    makeColumn(
      id,
      title,
      color,
      open.filter((l) => dueBucket(l, now) === id),
    ),
  );
}
