import type { TLeadDto } from '../../shared/api/types';
import { addDaysIso, todayIso } from '../../shared/lib/date';
import { dueKey, isOpen, isTracked, isWaiting, stepState } from './step';
import { DAYS_PER_WEEK } from '../../shared/config/time';

export { todayIso };

/** Счётчики для меню: дела на сегодня (просрочено + сегодня, мой ход) и кто ждёт ответа. */
export function leadCounters(leads: TLeadDto[], today = todayIso()) {
  let todo = 0;
  let waiting = 0;
  let active = 0;
  for (const l of leads) {
    if (!isTracked(l)) continue;
    if (isOpen(l)) active++;
    if (l.nextActionOwner === 'client') waiting++;
    else if (l.nextDate && l.nextDate <= today) todo++;
  }
  return { todo, waiting, active };
}

const byDue = (a: TLeadDto, b: TLeadDto) => dueKey(a).localeCompare(dueKey(b));

/** Группы экрана «Сегодня» (Этап 3а: без задач и продлений, они появятся на Этапах 6 и 7). */
export function groupToday(leads: TLeadDto[], now = new Date()) {
  const open = leads.filter(isTracked);
  const mine = open.filter((l) => l.nextActionOwner === 'me');
  const weekEnd = addDaysIso(todayIso(now), DAYS_PER_WEEK);
  return {
    overdue: mine.filter((l) => stepState(l, now) === 'overdue').sort(byDue),
    today: mine.filter((l) => stepState(l, now) === 'today').sort(byDue),
    waiting: open.filter(isWaiting).sort((a, b) => (a.waitingSince ?? 0) - (b.waitingSince ?? 0)),
    noStep: mine.filter((l) => stepState(l, now) === 'none'),
    week: mine.filter((l) => stepState(l, now) === 'later' && l.nextDate <= weekEnd).sort(byDue),
  };
}
