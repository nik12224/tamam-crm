import type { TLeadRecord } from '../domain/lead';
import { NEXT_TYPE_LABELS } from '../domain/nextAction';
import { plural } from '../domain/notices';
import type { ITask } from '../domain/project';
import type { IRenewal } from '../domain/projectExtras';
import { addDays, dayDiff, shortDate, weekdayOf } from '../lib/time';
import type { IRepositories } from '../repositories/types';
import { rub } from '../services/projectService';
import type { IClock } from './when';

/** Строка списка «Сегодня»: лид, задача или продление. */
export interface ITodayItem {
  kind: 'lead' | 'task' | 'renewal';
  id: string;
  group: string;
  title: string;
  about: string;
  /** Срок продления, который видел человек: повторное «Продлил» его не сдвинет ещё раз. */
  due: string;
  /** Время шага, если назначено. */
  time?: string;
}

/** Группа шагов, у которых срок прошёл. */
export const LATE_GROUP = 'Просрочено';

const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

/** «сегодня 12:00», «завтра», «пт 02.01, 15:00», «просрочено 3 дня». */
export function dueWords(date: string, time: string, clock: IClock): string {
  if (!date) return 'без срока';
  const late = dayDiff(date, clock.today);
  if (late > 0) return `просрочено ${late} ${plural(late, 'день', 'дня', 'дней')}`;
  const at = time ? ` ${time}` : '';
  if (late === 0) return `сегодня${at}`;
  if (date === addDays(clock.today, 1)) return `завтра${at}`;
  return `${WEEKDAYS[weekdayOf(date)]} ${shortDate(date)}${time ? `, ${time}` : ''}`;
}

type TStep = Pick<TLeadRecord, 'nextActionType' | 'next'> & { waits: boolean };

/** «Созвон: обсудить демо», «Жду ответа: КП». */
export const stepWords = (s: TStep): string =>
  `${s.waits ? 'Жду ответа' : NEXT_TYPE_LABELS[s.nextActionType]}${s.next ? `: ${s.next}` : ''}`;

export const waitsClient = (l: TLeadRecord): boolean => l.waitingSince !== null;

const dueKey = (l: TLeadRecord): string => `${l.nextDate}T${l.nextTime || '00:00'}`;
const isLate = (l: TLeadRecord, c: IClock): boolean =>
  l.nextDate < c.today || (l.nextTime !== '' && l.nextTime < c.time);

export const leadItem = (l: TLeadRecord, group: string, clock: IClock): ITodayItem => ({
  kind: 'lead',
  id: l.id,
  group,
  title: l.name || 'Без имени',
  about: `${stepWords({ ...l, waits: waitsClient(l) })}, ${dueWords(l.nextDate, l.nextTime, clock)}`,
  due: '',
  time: l.nextTime,
});

function leadItems(leads: readonly TLeadRecord[], clock: IClock): ITodayItem[] {
  const due = leads
    .filter((l) => l.stage !== 'pause' && l.stage !== 'lost')
    .filter((l) => l.nextDate !== '' && l.nextDate <= clock.today)
    .sort((a, b) => dueKey(a).localeCompare(dueKey(b)));
  const mine = due.filter((l) => !waitsClient(l));
  const groups: [string, TLeadRecord[]][] = [
    [LATE_GROUP, mine.filter((l) => isLate(l, clock))],
    ['На сегодня', mine.filter((l) => !isLate(l, clock))],
    ['Пора напомнить клиенту', due.filter(waitsClient)],
  ];
  return groups.flatMap(([group, list]) => list.map((l) => leadItem(l, group, clock)));
}

export const renewalWords = (r: IRenewal, clock: IClock): string => {
  const left = dayDiff(clock.today, r.due);
  const when =
    left < 0
      ? `срок прошёл ${shortDate(r.due)}`
      : left === 0
        ? 'сегодня последний день'
        : `до ${shortDate(r.due)}`;
  return `${when}${r.amount ? `, ${rub(r.amount)}` : ''}`;
};

/** Всё, что человек видит в «Сегодня»: шаги по лидам, задачи и продления. */
export async function loadToday(repos: IRepositories, clock: IClock, now: number) {
  const [leads, projects, loose, extras] = await Promise.all([
    repos.leads.list(),
    repos.projects.list(),
    repos.projects.looseTasks(now),
    repos.extras.all(),
  ]);
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const task = (t: ITask): ITodayItem => ({
    kind: 'task',
    id: t.id,
    group: 'Задачи',
    title: t.title,
    about: [names.get(t.projectId ?? ''), dueWords(t.due, '', clock)].filter(Boolean).join(', '),
    due: t.due,
  });
  const tasks = [...projects.flatMap((p) => p.tasks.filter((t) => t.who === 'me')), ...loose]
    .filter((t) => t.doneAt === null && t.due !== '' && t.due <= clock.today)
    .sort((a, b) => a.due.localeCompare(b.due));
  const renewals = extras.renewals
    .filter((r) => dayDiff(clock.today, r.due) <= r.remindDays)
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((r) => ({
      kind: 'renewal' as const,
      id: r.id,
      group: 'Продлить',
      title: [r.title, names.get(r.projectId ?? '')].filter(Boolean).join(', '),
      about: renewalWords(r, clock),
      due: r.due,
    }));
  return [...leadItems(leads, clock), ...tasks.map(task), ...renewals] satisfies ITodayItem[];
}
