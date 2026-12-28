import { addDays, nextWeekday } from '../lib/time';

/** Сегодня и сейчас по часам CRM. */
export interface IClock {
  /** ГГГГ-ММ-ДД */
  today: string;
  /** ЧЧ:ММ */
  time: string;
}

export interface IWhen {
  date: string;
  time: string;
  /** Где в тексте началась дата или время, -1: их нет. */
  at: number;
  /** Текст без даты и времени, той же длины. */
  rest: string;
}

const WEEK = 7;
const MONTH_DAYS = 30;
const PAIR = 2;
const CENTURY = 2000;
const NOON = 12;
/** «В 3» это три часа дня: до восьми утра дела не назначают. */
const EARLY_HOUR = 7;

/** Слово целиком: обычная граница \b в JavaScript не понимает русские буквы. */
export const word = (source: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d])`, 'iu');

const p2 = (n: number): string => String(n).padStart(2, '0');

/** Настоящая дата или null (31 февраля). Прошедшая без года переносится на следующий год. */
function dateOf(
  day: number,
  month: number,
  year: string | undefined,
  today: string,
): string | null {
  const thisYear = Number(today.slice(0, 'ГГГГ'.length));
  const make = (y: number): string | null => {
    const d = new Date(Date.UTC(y, month - 1, day));
    return d.getUTCMonth() === month - 1 && d.getUTCDate() === day
      ? `${y}-${p2(month)}-${p2(day)}`
      : null;
  };
  if (year) return make(year.length === 2 ? CENTURY + Number(year) : Number(year));
  const iso = make(thisYear);
  return iso && iso < today ? make(thisYear + 1) : iso;
}

const MONTHS = [
  'янв',
  'фев',
  'мар',
  'апр',
  'ма[йя]',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];
/** С воскресенья, как в Date: «в пятницу», «до пятницы», «пт». */
const WEEKDAYS = [
  'воскресень[ея]|вс',
  'понедельника?|пн',
  'вторника?|вт',
  'сред[уы]|ср',
  'четверга?|чт',
  'пятниц[уы]|пт',
  'суббот[уы]|сб',
];
const PRE = '(?:(?:в|во|до|к|на)\\s+)?';

type TFind = (m: RegExpMatchArray, today: string) => string | null;
const DATES: readonly [RegExp, TFind][] = [
  [word(`${PRE}послезавтра`), (_m, t) => addDays(t, PAIR)],
  [word(`${PRE}завтра`), (_m, t) => addDays(t, 1)],
  [word(`${PRE}сегодня`), (_m, t) => t],
  [
    word('через\\s+(?:(\\d{1,2}|пару)\\s+)?(день|дня|дней|недел[юиь]|месяц(?:а|ев)?)'),
    (m, t) => {
      const n = m[1] ? Number(m[1]) || PAIR : 1;
      const unit = m[2]!.toLowerCase();
      return addDays(
        t,
        n * (unit.startsWith('нед') ? WEEK : unit.startsWith('мес') ? MONTH_DAYS : 1),
      );
    },
  ],
  [
    word(`${PRE}(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{4}|\\d{2}))?`),
    (m, t) => dateOf(Number(m[1]), Number(m[2]), m[3], t),
  ],
  [
    word(`${PRE}(\\d{1,2})\\s+(${MONTHS.map((x) => `${x}\\p{L}*`).join('|')})`),
    (m, t) =>
      dateOf(
        Number(m[1]),
        MONTHS.findIndex((x) => new RegExp(`^${x}`, 'iu').test(m[2]!)) + 1,
        undefined,
        t,
      ),
  ],
  ...WEEKDAYS.map((x, day): [RegExp, TFind] => [
    word(`${PRE}(?:${x})`),
    (_m, t) => nextWeekday(t, day),
  ]),
];

const HOUR = '([01]?\\d|2[0-3])';
const TIMES: readonly RegExp[] = [
  word(`(?:(?:в|к)\\s+)?${HOUR}:([0-5]\\d)()`),
  word(`(?:в|к)\\s+${HOUR}[.-]([0-5]\\d)()`),
  word(`(?:в|к)\\s+${HOUR}()(?:\\s*(?:час(?:а|ов)?|ч))?(?:\\s+(утра|дня|вечера))?`),
];

function hourOf(raw: string, part: string | undefined): string {
  const h = Number(raw);
  const evening = part ? !/утра/i.test(part) : raw.length === 1 && h > 0 && h <= EARLY_HOUR;
  return p2(evening && h < NOON ? h + NOON : h);
}

const blank = (s: string, m: RegExpMatchArray): string =>
  s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index! + m[0].length);

/** Находит в тексте день и время: «завтра в 12», «в пятницу», «15 января», «через неделю», «05.01 в 9:30». */
export function findWhen(text: string, clock: IClock): IWhen {
  let rest = text;
  let date = '';
  let time = '';
  let at = -1;
  const mark = (m: RegExpMatchArray) => {
    at = at < 0 ? m.index! : Math.min(at, m.index!);
    rest = blank(rest, m);
  };
  for (const [re, find] of DATES) {
    const m = rest.match(re);
    const iso = m && find(m, clock.today);
    if (!iso) continue;
    date = iso;
    mark(m);
    break;
  }
  for (const re of TIMES) {
    const m = rest.match(re);
    if (!m) continue;
    time = `${hourOf(m[1]!, m[3])}:${m[2] || '00'}`;
    mark(m);
    break;
  }
  // время без дня: сегодня, а если уже прошло, завтра
  if (time && !date) date = time > clock.time ? clock.today : addDays(clock.today, 1);
  return { date, time, at, rest };
}
