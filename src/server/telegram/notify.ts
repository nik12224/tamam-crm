/**
 * Уведомления бота, когда CRM закрыта: утренняя сводка, напоминание о шаге, «открыли демо».
 * Запускается раз в минуту по расписанию Cloudflare (src/server/index.ts, scheduled).
 */
import {
  claimNotice,
  findDue,
  noticeDone,
  sentKey,
  type IDemoRow,
  type IStepRow,
} from '../auth/telegramNotices';
import { listLinks, putDraft, setBlocked, type ITelegramLink } from '../auth/telegramStore';
import { HTTP_STATUS } from '../config/http';
import { NOTIFY } from '../config/telegram';
import { HOURS_PER_DAY, MINUTES_PER_HOUR } from '../config/time';
import { REMIND_BEFORE_MIN } from '../domain/notices';
import { clockTime, dayDiff, isoDay } from '../lib/time';
import { createD1Repositories } from '../repositories/d1';
import { callTelegram, TelegramError, type IScreen } from './api';
import * as ui from './screens';
import { leadItem, loadToday } from './today';
import type { IClock } from './when';

export interface INotifyOptions {
  db: D1Database;
  token: string;
  /** Общий часовой пояс CRM: для тех, чей браузер свой ещё не прислал. */
  tz: string;
}

interface IJob {
  who: ITelegramLink;
  /** Номер уведомления: одно и то же дважды не уйдёт. */
  id: string;
  silent: boolean;
  /** null: сообщать уже не о чем. */
  build: () => Promise<IScreen | null>;
}

const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(':');
  return Number(h) * MINUTES_PER_HOUR + Number(m);
};
/** Сколько минут от «сейчас» до срока по часам человека, минус: срок прошёл. */
const minutesTo = (date: string, time: string, clock: IClock): number =>
  dayDiff(clock.today, date) * HOURS_PER_DAY * MINUTES_PER_HOUR +
  minutesOf(time) -
  minutesOf(clock.time);

const isNight = (clock: IClock): boolean => {
  const hour = Math.floor(minutesOf(clock.time) / MINUTES_PER_HOUR);
  return hour >= NOTIFY.QUIET_FROM_HOUR || hour < NOTIFY.QUIET_UNTIL_HOUR;
};

class Person {
  private readonly clock: IClock;
  private readonly tz: string;

  constructor(
    private readonly o: INotifyOptions,
    private readonly who: ITelegramLink,
    private readonly origin: string,
    private readonly now: number,
  ) {
    this.tz = who.settings.tz || o.tz;
    this.clock = { today: isoDay(this.tz, now), time: clockTime(this.tz, now) };
  }

  private get repos() {
    return createD1Repositories(this.o.db, this.who.ownerId);
  }

  steps(rows: readonly IStepRow[]): IJob[] {
    if (!this.who.settings.tgSteps) return [];
    return rows
      .filter((r) => r.owner_id === this.who.ownerId)
      .filter((r) => {
        const left = minutesTo(r.next_date, r.next_time, this.clock);
        return left <= REMIND_BEFORE_MIN && left >= -NOTIFY.STEP_LATE_MIN;
      })
      .map((r) => ({
        who: this.who,
        id: `step:${r.id}:${r.next_date}:${r.next_time}`,
        silent: false,
        build: () => this.step(r),
      }));
  }

  private async step(r: IStepRow): Promise<IScreen | null> {
    const lead = await this.repos.leads.get(r.id);
    if (!lead || lead.nextDate !== r.next_date || lead.nextTime !== r.next_time) return null;
    // список из одного дела: «Готово» и «На завтра» работают как в «Сегодня»
    const list = [leadItem(lead, 'На сегодня', this.clock)];
    const id = await putDraft(this.o.db, this.who.ownerId, 'list', list, this.now);
    return ui.stepReminder(`${id}:0`, lead, this.clock, this.origin);
  }

  /** Одно сообщение в день на каждое демо: повторные открытия видно в CRM. */
  demos(rows: readonly IDemoRow[]): IJob[] {
    if (!this.who.settings.tgDemo) return [];
    return rows
      .filter((r) => r.owner_id === this.who.ownerId)
      .map((r) => ({
        who: this.who,
        id: `demo:${r.site_id}:${isoDay(this.tz, r.at)}`,
        silent: isNight(this.clock),
        build: async () =>
          ui.demoOpened(
            { name: r.who, phone: r.phone, leadId: r.lead_id },
            clockTime(this.tz, r.at),
            this.origin,
          ),
      }));
  }

  digest(): IJob[] {
    const { tgDigest, digestTime } = this.who.settings;
    const late = -minutesTo(this.clock.today, digestTime, this.clock);
    if (!tgDigest || late < 0 || late >= NOTIFY.DIGEST_LATE_MIN) return [];
    return [
      {
        who: this.who,
        id: `digest:${this.clock.today}`,
        silent: false,
        build: async () => {
          const items = await loadToday(this.repos, this.clock, this.now);
          return items.length ? ui.digest(items, digestTime, this.clock) : null;
        },
      },
    ];
  }
}

/** Возвращает false, если человек остановил бота: остальное ему в этот раз не шлём. */
async function deliver(o: INotifyOptions, job: IJob): Promise<boolean> {
  const { ownerId, tgUserId } = job.who;
  if (!(await claimNotice(o.db, ownerId, job.id, Date.now()))) return true;
  try {
    const screen = await job.build();
    if (screen)
      await callTelegram(o.token, 'sendMessage', {
        chat_id: tgUserId,
        text: screen.text,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        disable_notification: job.silent,
        reply_markup: { inline_keyboard: screen.buttons ?? [] },
      });
  } catch (err) {
    const code = err instanceof TelegramError ? err.code : -1;
    console.error('telegram notify', err instanceof Error ? err.message : 'error');
    if (code === HTTP_STATUS.FORBIDDEN) {
      await setBlocked(o.db, ownerId, true);
      return false;
    }
    // остальные ошибки временные: не отмечаем, следующая проверка попробует ещё раз
    if (code !== HTTP_STATUS.BAD_REQUEST) return true;
  }
  await noticeDone(o.db, ownerId, job.id);
  return true;
}

/** Одна проверка: находит, что пора прислать, и отправляет. Срочное первым. */
export async function runNotifications(o: INotifyOptions): Promise<void> {
  const now = Date.now();
  const links = await listLinks(o.db, now);
  if (!links.length) return;
  // адрес CRM запоминаем, когда бот ставит кнопку «CRM»: у проверки по расписанию своего адреса нет
  const known = links.find((l) => l.menuUrl)?.menuUrl;
  if (!known) return;
  const { steps, demos, busy } = await findDue(o.db, now);
  const people = links.map((l) => new Person(o, l, new URL(l.menuUrl || known).origin, now));
  const jobs = [
    ...people.flatMap((p) => p.steps(steps)),
    ...people.flatMap((p) => p.demos(demos)),
    ...people.flatMap((p) => p.digest()),
  ].filter((j) => !busy.has(sentKey(j.who.ownerId, j.id)));
  const stopped = new Set<string>();
  for (const job of jobs.slice(0, NOTIFY.PER_RUN))
    if (!stopped.has(job.who.ownerId) && !(await deliver(o, job))) stopped.add(job.who.ownerId);
}
