/** Тексты и правила уведомлений, общие для CRM и бота в Telegram. */

/** За сколько минут до шага со временем приходит напоминание. */
export const REMIND_BEFORE_MIN = 10;

const HOUR_MORNING_UNTIL = 12;
const HOUR_DAY_UNTIL = 18;

export const plural = (n: number, one: string, few: string, many: string): string =>
  new Map([
    ['one', one],
    ['few', few],
  ]).get(new Intl.PluralRules('ru').select(n)) ?? many;

function greeting(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  if (h < HOUR_MORNING_UNTIL) return 'Доброе утро';
  return h < HOUR_DAY_UNTIL ? 'Добрый день' : 'Добрый вечер';
}

/** Текст утренней сводки: «Доброе утро. Сегодня 5 дел, 2 просрочено.» */
export function digestText(today: number, overdue: number, digestTime: string): string {
  const hi = greeting(digestTime);
  if (today === 0 && overdue === 0) return `${hi}. На сегодня дел нет.`;
  const first = `Сегодня ${today} ${plural(today, 'дело', 'дела', 'дел')}`;
  return `${hi}. ${first}${overdue > 0 ? `, ${overdue} просрочено` : ''}.`;
}
