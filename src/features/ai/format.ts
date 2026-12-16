import { MS_PER_MINUTE } from '../../server/config/time';

const MINUTES_IN_HOUR = 60;
const HOURS_IN_DAY = 24;

/** «только что», «5 мин назад», «3 ч назад», иначе дата. */
export function ago(ms: number | null, now = Date.now()): string {
  if (!ms) return 'ещё не обращалась';
  const min = Math.floor((now - ms) / MS_PER_MINUTE);
  if (min < 1) return 'только что';
  if (min < MINUTES_IN_HOUR) return `${min} мин назад`;
  const h = Math.floor(min / MINUTES_IN_HOUR);
  if (h < HOURS_IN_DAY) return `${h} ч назад`;
  return new Date(ms).toLocaleDateString('ru-RU');
}
