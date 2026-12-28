import type { TLeadDto } from '../../shared/api/types';
import {
  addDaysIso,
  dayMonth,
  daysBetween,
  hhmmOf,
  plural,
  todayIso,
  weekdayShort,
} from '../../shared/lib/date';
import { MINUTES_PER_HOUR, MS_PER_DAY, MS_PER_HOUR } from '../../shared/config/time';

export type TStepState = 'none' | 'overdue' | 'today' | 'later';

/** Лид в воронке: не Пауза, не Отказ и ещё не клиент. */
export const isOpen = (l: TLeadDto): boolean =>
  l.stage !== 'pause' && l.stage !== 'lost' && !l.client;
/** За кем следит «Сегодня»: лиды в воронке и клиенты, у которых назначен шаг со сроком. */
export const isTracked = (l: TLeadDto): boolean => isOpen(l) || (l.client && l.nextDate !== '');
export const isWaiting = (l: TLeadDto): boolean => isTracked(l) && l.nextActionOwner === 'client';

const minutes = (hm: string): number => {
  const [h = 0, m = 0] = hm.split(':').map(Number);
  return h * MINUTES_PER_HOUR + m;
};

/** Просрочено: дата раньше сегодняшней или сегодня, но время уже прошло. */
export function stepState(l: TLeadDto, now = new Date()): TStepState {
  if (!l.nextDate) return 'none';
  const t = todayIso(now);
  if (l.nextDate < t) return 'overdue';
  if (l.nextDate > t) return 'later';
  return l.nextTime && l.nextTime < hhmmOf(now) ? 'overdue' : 'today';
}

/** «просрочено 2 дня», «просрочено 5 ч», «15:00», «завтра 10:00», «вт 16.12, 10:00». */
export function dueLabel(l: TLeadDto, now = new Date()): string {
  const state = stepState(l, now);
  if (state === 'none') return 'нет шага';
  const t = todayIso(now);
  if (state === 'overdue') {
    if (l.nextDate < t) {
      const d = daysBetween(l.nextDate, t);
      return `просрочено ${d} ${plural(d, 'день', 'дня', 'дней')}`;
    }
    const mins = minutes(hhmmOf(now)) - minutes(l.nextTime);
    return mins >= MINUTES_PER_HOUR
      ? `просрочено ${Math.floor(mins / MINUTES_PER_HOUR)} ч`
      : `просрочено ${Math.max(mins, 1)} мин`;
  }
  if (state === 'today') return l.nextTime || 'сегодня';
  if (l.nextDate === addDaysIso(t, 1)) return `завтра${l.nextTime ? ` ${l.nextTime}` : ''}`;
  return `${weekdayShort(l.nextDate)} ${dayMonth(l.nextDate)}${l.nextTime ? `, ${l.nextTime}` : ''}`;
}

/** Ключ для сортировки по сроку: без срока в конец. */
/** Срок для узкой строки на телефоне: «3 дн», «5 ч», «15:00»; на сегодня без времени пусто. */
export function dueShort(l: TLeadDto, now = new Date()): string {
  const state = stepState(l, now);
  if (state === 'today') return l.nextTime;
  if (state !== 'overdue') return dueLabel(l, now);
  const t = todayIso(now);
  if (l.nextDate < t) return `${daysBetween(l.nextDate, t)} дн`;
  const mins = minutes(hhmmOf(now)) - minutes(l.nextTime);
  return mins >= MINUTES_PER_HOUR
    ? `${Math.floor(mins / MINUTES_PER_HOUR)} ч`
    : `${Math.max(mins, 1)} мин`;
}

export const dueKey = (l: TLeadDto): string =>
  l.nextDate ? `${l.nextDate}T${l.nextTime || '00:00'}` : '9999';

/** Сколько полных суток клиент молчит с метки «жду ответа». */
export const silentDays = (l: TLeadDto, now = Date.now()): number =>
  l.waitingSince ? Math.floor((now - l.waitingSince) / MS_PER_DAY) : 0;

/** «молчит 5 дн.», «молчит 7 ч». */
export function silentLabel(l: TLeadDto, now = Date.now()): string {
  if (!l.waitingSince) return 'ждём';
  const d = silentDays(l, now);
  if (d >= 1) return `молчит ${d} дн.`;
  const h = Math.floor((now - l.waitingSince) / MS_PER_HOUR);
  return h < 1 ? 'ждём ответ' : `молчит ${h} ч`;
}

/** «6 дн. назад», «сегодня». */
export function agoLabel(ts: number, now = Date.now()): string {
  const d = Math.floor((now - ts) / MS_PER_DAY);
  return d < 1 ? 'сегодня' : `${d} дн. назад`;
}

/** Две буквы для аватара: «Медресе «Нур»» даёт «МН». */
export function initials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  return (
    words
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  );
}
