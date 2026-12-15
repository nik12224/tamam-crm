import { MS_PER_DAY } from '../config/time';
/** Год, который подставляем, если в дате его нет. */
const FALLBACK_YEAR = 1970;
/** Десятичное основание и границы для склонения числительных. */
const DECIMAL_BASE = 10;
const TEENS_FROM = 10;
const TEENS_TO = 20;
const FEW_UP_TO = 5;

const p2 = (n: number): string => String(n).padStart(2, '0');

/** Дата YYYY-MM-DD по часам устройства. */
export const isoOf = (d: Date): string =>
  `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const todayIso = (now = new Date()): string => isoOf(now);
export const hhmmOf = (now = new Date()): string => `${p2(now.getHours())}:${p2(now.getMinutes())}`;

export function parseIso(iso: string): Date {
  const [y = FALLBACK_YEAR, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysIso(iso: string, n: number): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
}

/** Сколько суток от a до b (b позже a: положительное). */
export const daysBetween = (a: string, b: string): number =>
  Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / MS_PER_DAY);

const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MONTHS = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];
const WEEKDAYS_LONG = [
  'Воскресенье',
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
];

export const weekdayShort = (iso: string): string => WEEKDAYS[parseIso(iso).getDay()] ?? '';
/** «16.12» */
export function dayMonth(iso: string): string {
  const [, m = '', d = ''] = iso.split('-');
  return `${d}.${m}`;
}
/** «Понедельник, 15 декабря» */
export const longToday = (now = new Date()): string =>
  `${WEEKDAYS_LONG[now.getDay()] ?? ''}, ${now.getDate()} ${MONTHS[now.getMonth()] ?? ''}`;
/** «12 декабря» по DD.MM из истории. */
export function dayMonthWords(dm: string): string {
  const [d = '', m = ''] = dm.split('.');
  return `${Number(d)} ${MONTHS[Number(m) - 1] ?? ''}`;
}

/** Склонение: plural(2, 'день', 'дня', 'дней') = «дня». */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % DECIMAL_BASE;
  if (a > TEENS_FROM && a < TEENS_TO) return many;
  if (b > 1 && b < FEW_UP_TO) return few;
  return b === 1 ? one : many;
}

export interface IHistoryWhen {
  /** Дата YYYY-MM-DD. */
  iso: string;
  /** «23:15». */
  time: string;
}

/**
 * Разбирает отметку истории: новую «14.12.2026 23:15» и старую «14.12 23:15» без года.
 * Для старой год угадываем: текущий, а если дата получается в будущем дальше завтрашнего, то прошлый.
 * Непонятный формат даёт null.
 */
export function parseHistoryStamp(at: string, now = new Date()): IHistoryWhen | null {
  const m = at.trim().match(/^(\d{2})\.(\d{2})(?:\.(\d{4}))?[ ,]+(\d{2}:\d{2})/);
  if (!m) return null;
  const [, d = '', mo = '', y, time = ''] = m;
  let year = y ? Number(y) : now.getFullYear();
  const make = (yr: number) => `${yr}-${mo}-${d}`;
  if (!y && make(year) > addDaysIso(todayIso(now), 1)) year -= 1;
  const iso = make(year);
  const check = parseIso(iso);
  if (check.getMonth() + 1 !== Number(mo) || check.getDate() !== Number(d)) return null;
  return { iso, time };
}

/** «Сегодня», «Вчера», «12 декабря», а для другого года «12 декабря 2025». */
export function dayLabel(iso: string, now = new Date()): string {
  const today = todayIso(now);
  if (iso === today) return 'Сегодня';
  if (iso === addDaysIso(today, -1)) return 'Вчера';
  const [y = '', mo = '', d = ''] = iso.split('-');
  const base = `${Number(d)} ${MONTHS[Number(mo) - 1] ?? ''}`;
  return Number(y) === now.getFullYear() ? base : `${base} ${y}`;
}
