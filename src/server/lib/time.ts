import { DAYS_PER_WEEK, MS_PER_DAY } from '../config/time';

export const DEFAULT_TZ = 'Asia/Baku';

function parts(tz: string, now: Date, opts: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hourCycle: 'h23',
    ...opts,
  }).formatToParts(now)) {
    out[p.type] = p.value;
  }
  return out;
}

/**
 * Отметка для истории лида: «14.12.2026 23:15». Год нужен, чтобы записи разных лет не путались.
 * Старые записи (без года, «14.12 23:15») остаются как есть, интерфейс читает оба вида.
 */
export function historyStamp(tz: string, now = new Date()): string {
  const p = parts(tz, now, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`;
}

/** «2026-12-14» превращает в «14.12» для текстов истории. */
export function shortDate(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  return `${d}.${m}`;
}

/** Дата «2026-12-18» в часовом поясе человека: по ней считаются дни для наставника. */
export function isoDay(tz: string, at: number): string {
  const p = parts(tz, new Date(at), { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}-${p.month}-${p.day}`;
}

/** «23:15» в часовом поясе человека. */
export function clockTime(tz: string, at: number): string {
  const p = parts(tz, new Date(at), { hour: '2-digit', minute: '2-digit' });
  return `${p.hour}:${p.minute}`;
}

/** Есть ли такой часовой пояс: «Europe/Moscow». */
export function isTimeZone(tz: string): boolean {
  try {
    return Boolean(new Intl.DateTimeFormat('en-GB', { timeZone: tz }));
  } catch {
    return false;
  }
}

/** Дата плюс столько-то дней, без часовых поясов: «2026-12-31» и 1 дают «2027-01-01». */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 'ГГГГ-ММ-ДД'.length);
}

/** Сколько дней от a до b. */
export const dayDiff = (a: string, b: string): number =>
  Math.round((Date.parse(b) - Date.parse(a)) / MS_PER_DAY);

/** День недели даты: 0 воскресенье. */
export const weekdayOf = (iso: string): number => new Date(`${iso}T00:00:00Z`).getUTCDay();

/** Ближайший такой день недели после сегодняшнего. */
export const nextWeekday = (today: string, day: number): string =>
  addDays(today, ((day - weekdayOf(today) + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK) + 1);
