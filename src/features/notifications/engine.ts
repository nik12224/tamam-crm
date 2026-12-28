import type { TLeadDto } from '../../shared/api/types';
import { MS_PER_MINUTE } from '../../shared/config/time';
import { hhmmOf, plural, todayIso } from '../../shared/lib/date';
import { NEXT_TYPE_LABELS } from '../../server/domain/nextAction';
import type { IUserSettings } from '../../server/domain/userSettings';
import { DEMO_FRESH_MS } from '../demo/queries';
import { isTracked } from '../leads/step';

/** За сколько минут до шага со временем приходит напоминание. */
export const REMIND_BEFORE_MIN = 10;

/** Что нужно знать об открытии демо, чтобы показать уведомление. */
export interface IDemoEvent {
  id: number;
  at: number;
  leadId: string | null;
  /** Кто открыл: имя лида или, если лида нет, название демо. */
  who: string;
}

export interface INotice {
  /** Стабильный номер: по нему помним, что уведомление прочитано и уже показано. */
  id: string;
  kind: 'digest' | 'step' | 'demo';
  /** Когда уведомление стало актуальным, мс. */
  at: number;
  /** Кто или что: имя лида. Пусто у сводки. Длинное имя интерфейс обрезает многоточием. */
  title: string;
  text: string;
  /** Лид, который открывается по нажатию. У сводки его нет. */
  leadId: string | null;
}

const HOUR_MORNING_UNTIL = 12;
const HOUR_DAY_UNTIL = 18;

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

/**
 * Какие уведомления сейчас актуальны. Чистая функция: время приходит параметром.
 * Сводка появляется после заданного часа и держится весь день. Напоминание о шаге со временем
 * появляется за REMIND_BEFORE_MIN минут и остаётся до конца дня.
 */
export function buildNotices(
  leads: TLeadDto[],
  now: Date,
  s: IUserSettings,
  demo: readonly IDemoEvent[] = [],
  /** Сроки моих задач из проектов (сегодня и раньше): они тоже входят в сводку. */
  taskDues: readonly string[] = [],
): INotice[] {
  if (!s.notify) return [];
  const day = todayIso(now);
  const mine = leads.filter((l) => isTracked(l) && l.nextActionOwner === 'me' && l.nextDate);
  const out: INotice[] = [];

  const digestAt = new Date(`${day}T${s.digestTime}`).getTime();
  if (now.getTime() >= digestAt) {
    const today =
      mine.filter((l) => l.nextDate === day).length + taskDues.filter((d) => d === day).length;
    const overdue =
      mine.filter((l) => l.nextDate < day).length + taskDues.filter((d) => d < day).length;
    out.push({
      id: `digest:${day}`,
      kind: 'digest',
      at: digestAt,
      title: '',
      text: digestText(today, overdue, s.digestTime),
      leadId: null,
    });
  }

  if (s.reminders) {
    for (const l of mine) {
      if (l.nextDate !== day || !l.nextTime) continue;
      const due = new Date(`${day}T${l.nextTime}`).getTime();
      const start = due - REMIND_BEFORE_MIN * MS_PER_MINUTE;
      if (now.getTime() < start) continue;
      // Время шага называем по часам: «Созвон в 12:29». «Через N минут» расходилось бы с подписью.
      const what = `${NEXT_TYPE_LABELS[l.nextActionType]} в ${l.nextTime}${l.next ? `: ${l.next}` : ''}`;
      out.push({
        id: `step:${l.id}:${l.nextDate}:${l.nextTime}`,
        kind: 'step',
        at: start,
        title: l.name || 'Без имени',
        text: now.getTime() >= due ? `Пора. ${what}` : what,
        leadId: l.id,
      });
    }
  }
  // Открытия демо: только свежие, за последние сутки.
  for (const d of demo) {
    if (now.getTime() - d.at > DEMO_FRESH_MS) continue;
    out.push({
      id: `demo:${d.id}`,
      kind: 'demo',
      at: d.at,
      title: d.who,
      text: 'открыл демо',
      leadId: d.leadId,
    });
  }
  return out.sort((a, b) => b.at - a.at);
}

export const timeLabel = (ms: number): string => hhmmOf(new Date(ms));
