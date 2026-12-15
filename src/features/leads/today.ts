import type { LeadDto } from '../../shared/api/types';

/** Сегодняшняя дата YYYY-MM-DD по часам устройства. */
export const todayIso = (now = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

const closed = (l: LeadDto) => l.stage === 'pause' || l.stage === 'lost';

/** Счётчики для меню: дела на сегодня (просрочено + сегодня, мой ход) и кто ждёт ответа. */
export function leadCounters(leads: LeadDto[], today = todayIso()) {
  let todo = 0;
  let waiting = 0;
  let active = 0;
  for (const l of leads) {
    if (closed(l)) continue;
    active++;
    if (l.nextActionOwner === 'client') waiting++;
    else if (l.nextDate && l.nextDate <= today) todo++;
  }
  return { todo, waiting, active };
}
