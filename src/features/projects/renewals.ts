import type { IRenewal } from '../../server/domain/projectExtras';
import type { IProject } from '../../server/domain/project';
import { DAYS_PER_WEEK } from '../../shared/config/time';
import { dayMonthWords, daysBetween, dayMonth, todayIso } from '../../shared/lib/date';
import { daysWord, rubles, type IPill } from './model';

const MONTH_DAYS = 30;

/** Пора продлевать: срок прошёл или до него осталось не больше выбранных дней. */
export const isRenewalDue = (r: IRenewal, today = todayIso()): boolean =>
  daysBetween(today, r.due) <= r.remindDays;

/** «прошло 3 дня», «сегодня», «через 8 дней». */
export function renewalPill(r: IRenewal, today = todayIso()): IPill {
  const d = daysBetween(today, r.due);
  if (d < 0) return { text: `прошло ${daysWord(-d)}`, tone: 'red' };
  if (d === 0) return { text: 'сегодня', tone: 'red' };
  const text = d === 1 ? 'завтра' : `через ${daysWord(d)}`;
  return { text, tone: isRenewalDue(r, today) ? 'amber' : 'plain' };
}

/** «5 января», для другого года «5 января 2028». */
export function fullDate(iso: string, today = todayIso()): string {
  const year = iso.slice(0, 'ГГГГ'.length);
  const day = dayMonthWords(dayMonth(iso));
  return today.startsWith(year) ? day : `${day} ${year}`;
}

/** «До 5 января 2028 · 1 500 ₽ в год · платит клиент» */
export const renewalLine = (r: IRenewal, today = todayIso()): string =>
  [
    `До ${fullDate(r.due, today)}`,
    r.amount > 0 && `${rubles(r.amount)} в ${r.period === 'year' ? 'год' : 'месяц'}`,
    r.payer === 'me' ? 'плачу я' : 'платит клиент',
  ]
    .filter(Boolean)
    .join(' · ');

export interface IRenewalRow {
  renewal: IRenewal;
  project: IProject | null;
}

/** Продления вместе с их проектами, ближайшие первыми. */
export function renewalRows(
  renewals: readonly IRenewal[],
  projects: readonly IProject[],
): IRenewalRow[] {
  const byId = new Map(projects.map((p) => [p.id, p]));
  return [...renewals]
    .sort((a, b) => a.due.localeCompare(b.due) || a.created - b.created)
    .map((renewal) => ({ renewal, project: byId.get(renewal.projectId ?? '') ?? null }));
}

export interface IRenewalGroup {
  title: string;
  hot?: boolean;
  rows: IRenewalRow[];
}

/** Общий список: что истекло, что на неделе, в течение месяца и позже. Пустых групп нет. */
export function renewalGroups(rows: readonly IRenewalRow[], today = todayIso()): IRenewalGroup[] {
  const within = (from: number, to: number) =>
    rows.filter(({ renewal }) => {
      const d = daysBetween(today, renewal.due);
      return d >= from && d <= to;
    });
  return [
    { title: 'Срок прошёл', hot: true, rows: within(-Infinity, -1) },
    { title: 'На этой неделе', rows: within(0, DAYS_PER_WEEK) },
    { title: 'В течение месяца', rows: within(DAYS_PER_WEEK + 1, MONTH_DAYS) },
    { title: 'Позже', rows: within(MONTH_DAYS + 1, Infinity) },
  ].filter((g) => g.rows.length > 0);
}

export function matchRenewal({ renewal, project }: IRenewalRow, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || [renewal.title, project?.name ?? ''].some((v) => v.toLowerCase().includes(s));
}
