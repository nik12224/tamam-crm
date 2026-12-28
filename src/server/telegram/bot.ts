/**
 * Бот CRM в Telegram: новый лид обычным сообщением, «Сегодня» и закрытие шага кнопками.
 * Кто пишет, решает только from.id из события; все данные идут через репозитории его владельца.
 * Кнопки считаем чужим вводом: перед действием сверяемся с базой, каждое нажатие получает ответ.
 */
import {
  codeLogin,
  findLink,
  getDraft,
  putDraft,
  saveDraft,
  saveMenuUrl,
  setBlocked,
  setWaiting,
  takeDraft,
  unlinkTelegram,
  redeemLinkCode,
  type ITelegramLink,
} from '../auth/telegramStore';
import { getUserSettings, saveUserSettings } from '../auth/store';
import { HTTP_STATUS } from '../config/http';
import { LIMITS } from '../config/limits';
import { TELEGRAM } from '../config/telegram';
import type { TLeadRecord } from '../domain/lead';
import { nextDue } from '../domain/projectExtras';
import { stageName, type TFunnel } from '../domain/funnel';
import { HttpError } from '../lib/http';
import { addDays, clockTime, historyStamp, isoDay, shortDate } from '../lib/time';
import { createD1Repositories } from '../repositories/d1';
import type { IRepositories } from '../repositories/types';
import { assertNoDuplicate, DUPLICATE_CODE, type IDuplicateInfo } from '../services/duplicates';
import { createLead, patchLead, scheduleNote } from '../services/leadService';
import { patchTask } from '../services/projectService';
import { finishStep } from '../services/touches';
import { parseValue } from '../validation/common';
import { completeStepSchema, leadCreateSchema, type TCompleteStepInput } from '../validation/lead';
import type { TTelegramUpdate, TTelegramUser } from '../validation/telegram';
import { callTelegram, TelegramError, type IScreen } from './api';
import { parseLead, parseStep, type ILeadDraft, type IStepDraft } from './leadText';
import { appUrl, setMenu } from './menu';
import * as ui from './screens';
import { loadToday, waitsClient, type ITodayItem } from './today';
import type { IClock } from './when';

export interface IBotOptions {
  db: D1Database;
  token: string;
  tz: string;
  /** Адрес CRM для кнопки «Открыть в CRM». */
  origin: string;
}

/** Черновик лида вместе с найденным дубликатом. */
interface ILeadData extends ILeadDraft {
  duplicateId?: string;
}
/** Закрываем шаг: какой именно (ключ), итог и новый шаг, пока не записали. */
interface IStepData {
  leadId: string;
  key: string;
  result: string;
  next: IStepDraft | null;
}
type TWaiting =
  { kind: 'result' | 'next'; id: string } | { kind: 'field'; id: string; field: string };

/** Ответ на нажатие: новый экран, всплывающая строка или и то и другое. */
interface IReply {
  screen?: IScreen;
  toast?: string;
}

const STALE: IReply = { toast: 'Эта кнопка устарела. Открой «Сегодня» или напиши лида заново.' };
const GONE = 'Запись не найдена: возможно, её удалили в CRM.';
const FAILED = 'Не получилось. Попробуй ещё раз через минуту.';
const FROM_BOT = 'из Telegram';

/** Шаг лида одной строкой: если в CRM он изменился, старая кнопка его не закроет. */
const stepKey = (l: TLeadRecord): string =>
  [l.next, l.nextDate, l.nextTime, l.nextActionType, waitsClient(l)].join('|');

class Bot {
  private readonly now = Date.now();

  constructor(
    private readonly o: IBotOptions,
    private readonly user: TTelegramUser,
  ) {}

  /** «Сегодня» и время считаем по часам человека. Раз он пишет, бот у него снова включён. */
  private async session(link: ITelegramLink): Promise<Session> {
    if (link.blocked) await setBlocked(this.o.db, link.ownerId, false);
    const tz = link.settings.tz || this.o.tz;
    const clock = { today: isoDay(tz, this.now), time: clockTime(tz, this.now) };
    const { stages } = await createD1Repositories(this.o.db, link.ownerId).funnel.get();
    return new Session(this.o, link, stages, clock, this.now);
  }

  // ---- Отправка ----

  private call(method: string, body: object) {
    return callTelegram(this.o.token, method, body);
  }

  send(screen: IScreen, menu = false) {
    const markup = screen.buttons
      ? { inline_keyboard: screen.buttons }
      : menu
        ? ui.MENU_KEYBOARD
        : undefined;
    return this.call('sendMessage', {
      chat_id: this.user.id,
      text: screen.text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(markup ? { reply_markup: markup } : {}),
    });
  }

  /** Меняет экран на месте. Если сообщение уже не изменить, присылает новое. */
  private async show(messageId: number | undefined, screen: IScreen): Promise<void> {
    if (messageId === undefined) return void (await this.send(screen));
    try {
      await this.call('editMessageText', {
        chat_id: this.user.id,
        message_id: messageId,
        text: screen.text,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: { inline_keyboard: screen.buttons ?? [] },
      });
    } catch (err) {
      if (!(err instanceof TelegramError) || err.code !== HTTP_STATUS.BAD_REQUEST) throw err;
      if (!/not modified/i.test(err.description)) await this.send(screen);
    }
  }

  // ---- Сообщения ----

  async message(text: string): Promise<void> {
    const start = /^\/start(?:@\w+)?\s+([\w-]+)$/.exec(text);
    if (start) return void (await this.send(await this.offerLink(start[1]!)));
    const link = await findLink(this.o.db, this.user.id, this.now);
    if (!link) return void (await this.send(ui.STRANGER));
    await this.menu(link);
    const { waiting } = link;
    if (waiting) await setWaiting(this.o.db, link.ownerId, '', this.now);
    const me = await this.session(link);

    const command = /^\/(\w+)/.exec(text)?.[1];
    if (command === 'today' || text === ui.MENU.today)
      return void (await this.send(await me.today()));
    if (command === 'new' || text === ui.MENU.add) return void (await this.send(ui.howToAdd()));
    if (command === 'notify') return void (await this.send(ui.notifySettings(link.settings)));
    if (command === 'stop') return void (await this.send(ui.ASK_UNLINK));
    if (command) return void (await this.send(ui.welcome(link.login), true));
    if (!text)
      return void (await this.send({ text: 'Пока понимаю только текст. Напиши лида словами.' }));
    if (text.length > TELEGRAM.TEXT_MAX)
      return void (await this.send({
        text: `Слишком длинно: одно сообщение до ${TELEGRAM.TEXT_MAX} знаков.`,
      }));
    await this.send(
      waiting ? await me.input(JSON.parse(waiting) as TWaiting, text) : await me.newLead(text),
    );
  }

  private async offerLink(code: string): Promise<IScreen> {
    const login = await codeLogin(this.o.db, code, this.now);
    return login ? ui.askLink(login, code) : ui.CODE_DEAD;
  }

  // ---- Кнопки ----

  async press(queryId: string, data: string, messageId: number | undefined): Promise<void> {
    let reply: IReply;
    try {
      reply = await this.reply(data);
    } catch (err) {
      // нажатие должно получить ответ при любой ошибке, иначе кнопка «крутится»
      await this.answer(queryId, err instanceof HttpError ? errorText(err) : FAILED);
      if (err instanceof HttpError) return;
      throw err;
    }
    await this.answer(queryId, reply.toast);
    if (reply.screen) await this.show(messageId, reply.screen);
  }

  private async answer(queryId: string, text?: string): Promise<void> {
    try {
      await this.call('answerCallbackQuery', {
        callback_query_id: queryId,
        ...(text ? { text: text.slice(0, TELEGRAM.TOAST_MAX) } : {}),
      });
    } catch (err) {
      // на старое нажатие ответить уже нельзя, само действие от этого не зависит
      if (!(err instanceof TelegramError)) throw err;
    }
  }

  private async reply(data: string): Promise<IReply> {
    const [area = '', action = '', id = '', arg = ''] = data.split(':');
    if (area === 'k') return this.link(action, id);
    const link = await findLink(this.o.db, this.user.id, this.now);
    if (!link) return { screen: ui.STRANGER };
    if (link.waiting) await setWaiting(this.o.db, link.ownerId, '', this.now);
    const me = await this.session(link);
    if (area === 'l') return me.lead(action, id, arg);
    if (area === 't') return me.todayAction(action, id, Number(arg));
    if (area === 's') return me.step(action, id, Number(arg));
    if (area === 'n') return me.notify(action);
    if (area === 'u') {
      if (action !== 'y') return { screen: { text: 'Хорошо, всё остаётся подключённым.' } };
      await unlinkTelegram(this.o.db, link.ownerId);
      await setMenu(this.o.token, this.user.id, null);
      return { screen: { text: 'Telegram отключён. Подключить снова можно в «Настройках» CRM.' } };
    }
    return STALE;
  }

  private async link(action: string, code: string): Promise<IReply> {
    if (action !== 'y') return { screen: { text: 'Не подключаю.' } };
    const { id, first_name: first, last_name: last, username } = this.user;
    const tg = {
      id,
      name: [first, last].filter(Boolean).join(' ').slice(0, LIMITS.SHORT),
      username: username ?? '',
    };
    if (!(await redeemLinkCode(this.o.db, code, tg, this.now))) return { screen: ui.CODE_DEAD };
    const link = await findLink(this.o.db, id, this.now);
    // нижнюю клавиатуру можно поставить только новым сообщением
    await this.send(ui.welcome(link?.login ?? ''), true);
    if (link) await this.menu(link);
    return { screen: ui.linked(this.o.origin) };
  }

  /** Кнопка «CRM» у поля ввода. Ставим один раз и заново, если CRM переехала на другой адрес. */
  private async menu(link: ITelegramLink): Promise<void> {
    const url = appUrl(this.o.origin);
    if (link.menuUrl !== url && (await setMenu(this.o.token, this.user.id, url)))
      await saveMenuUrl(this.o.db, link.ownerId, url);
  }
}

function errorText(err: HttpError): string {
  if (err.status === HTTP_STATUS.NOT_FOUND) return GONE;
  const fields = (err.details as { fields?: { message: string }[] } | undefined)?.fields;
  return fields?.[0]?.message ?? FAILED;
}

/** Действия подключённого человека: видит и меняет только своё. */
class Session {
  private readonly repos: IRepositories;

  constructor(
    private readonly o: IBotOptions,
    private readonly who: ITelegramLink,
    private readonly stages: TFunnel,
    private readonly clock: IClock,
    private readonly now: number,
  ) {
    this.repos = createD1Repositories(o.db, who.ownerId);
  }

  private get change() {
    const stamp = historyStamp(this.o.tz, new Date(this.now));
    return { now: this.now, stamp, stages: this.stages };
  }
  private wait(w: TWaiting) {
    return setWaiting(this.o.db, this.who.ownerId, JSON.stringify(w), this.now);
  }
  private put(kind: 'lead' | 'list' | 'step', data: unknown) {
    return putDraft(this.o.db, this.who.ownerId, kind, data, this.now);
  }
  private get<T>(kind: 'lead' | 'list' | 'step', id: string) {
    return getDraft<T>(this.o.db, this.who.ownerId, kind, id);
  }
  private save(id: string, data: unknown) {
    return saveDraft(this.o.db, this.who.ownerId, id, data);
  }
  private take<T>(kind: 'lead' | 'step', id: string) {
    return takeDraft<T>(this.o.db, this.who.ownerId, kind, id);
  }

  /** Текст после «Свой вариант» или после «Изменить». */
  async input(w: TWaiting, text: string): Promise<IScreen> {
    if (w.kind === 'field') return this.setField(w.id, w.field, text);
    const d = await this.get<IStepData>('step', w.id);
    const lead = d && (await this.repos.leads.get(d.leadId));
    if (!d || !lead) return { text: 'Этот шаг уже закрыт. Открой «Сегодня», там свежий список.' };
    if (text.length > LIMITS.LINE) {
      await this.wait(w);
      return { text: `Длинновато: нужно до ${LIMITS.LINE} знаков. Напиши короче.` };
    }
    if (w.kind === 'result') {
      await this.save(w.id, { ...d, result: text });
      return ui.askNext(w.id, lead, text);
    }
    const next = parseStep(text, this.clock);
    await this.save(w.id, { ...d, next });
    return next.date ? ui.checkNext(w.id, d.result, next, this.clock) : ui.askDay(w.id, next);
  }

  // ---- Новый лид ----

  async newLead(text: string): Promise<IScreen> {
    const leads = await this.repos.leads.list();
    const words = (pick: (l: TLeadRecord) => string) =>
      new Set(leads.map((l) => pick(l).trim().toLowerCase()).filter(Boolean));
    const known = { cities: words((l) => l.city), niches: words((l) => l.niche) };
    const draft: ILeadData = parseLead(text, this.clock, known);
    if (!draft.name && !draft.phone && !draft.step && !draft.note)
      return { text: 'Не понял. Напиши лида словами: название или имя, телефон, что сделать.' };
    return this.checkLead(await this.put('lead', draft), draft);
  }

  /** Показывает, что понял. Без имени сначала спросит имя. */
  private async checkLead(id: string, d: ILeadData): Promise<IScreen> {
    if (d.name) return ui.leadCheck(id, d, this.clock);
    await this.wait({ kind: 'field', id, field: 'name' });
    return ui.askName(id);
  }

  private async setField(id: string, field: string, text: string): Promise<IScreen> {
    const d = await this.get<ILeadData>('lead', id);
    if (!d || !ui.isDraftField(field))
      return { text: 'Эта карточка уже закрыта. Напиши лида заново.' };
    if (field === 'phone') {
      const { phone, morePhones } = parseLead(text, this.clock, NOTHING_KNOWN);
      if (!phone) {
        await this.wait({ kind: 'field', id, field });
        return { text: 'Не вижу номера. Напиши его целиком, например +7 900 000-00-12.' };
      }
      Object.assign(d, { phone, morePhones });
    } else if (field === 'step') d.step = parseStep(text, this.clock);
    else if (field === 'name') d.name = text.replace(/\s+/g, ' ').slice(0, LIMITS.NAME);
    else d.note = text;
    await this.save(id, d);
    return this.checkLead(id, d);
  }

  async lead(action: string, id: string, arg: string): Promise<IReply> {
    if (action === 'add' || action === 'dup') return this.addLead(id, action === 'dup');
    if (action === 'x')
      return (await this.take('lead', id)) ? { screen: { text: 'Хорошо, не добавляю.' } } : STALE;
    if (action === 'note') return this.noteToFound(id);
    const d = await this.get<ILeadData>('lead', id);
    if (!d) return STALE;
    if (action === 'v') return { screen: await this.checkLead(id, d) };
    if (action === 'e') return { screen: ui.leadEdit(id, d, this.clock) };
    if (action === 'f' && ui.isDraftField(arg)) {
      await this.wait({ kind: 'field', id, field: arg });
      return { screen: ui.askField(id, arg) };
    }
    const quick = action === 's' ? ui.QUICK_STEPS[Number(arg)] : undefined;
    if (!quick) return STALE;
    d.step = {
      owner: 'me',
      type: quick.type,
      text: '',
      date: addDays(this.clock.today, quick.days),
      time: '',
    };
    await this.save(id, d);
    return { screen: await this.checkLead(id, d) };
  }

  private async addLead(id: string, allow: boolean): Promise<IReply> {
    // черновик забираем до записи: из двух нажатий подряд лид создаст только одно
    const d = await this.take<ILeadData>('lead', id);
    if (!d) return STALE;
    try {
      const change = createLead(crypto.randomUUID(), leadInput(d), this.change);
      if (d.morePhones.length)
        change.record.extra.contacts = d.morePhones.map((p) => ({
          phone: p.replace(/\D/g, ''),
          label: 'Дополнительный',
        }));
      change.history = [
        { at: this.change.stamp, text: `Лид создан ${FROM_BOT}` },
        ...(d.note ? [{ at: this.change.stamp, text: `Заметка: ${d.note}` }] : []),
      ];
      await assertNoDuplicate(this.repos.leads, change.record, { allow });
      await this.repos.leads.create(change);
      return {
        screen: ui.added(d, this.clock, this.o.origin, change.record.id),
        toast: 'Добавлено',
      };
    } catch (err) {
      const same = err instanceof HttpError && err.code === DUPLICATE_CODE;
      const found = same ? (err.details as { lead: IDuplicateInfo }).lead : null;
      const again = await this.put('lead', found ? { ...d, duplicateId: found.id } : d);
      if (found)
        return {
          screen: ui.duplicate(again, {
            ...found,
            stage: stageName(found.stage, this.stages),
          }),
        };
      if (!(err instanceof HttpError)) throw err;
      return { screen: ui.leadEdit(again, d, this.clock), toast: errorText(err) };
    }
  }

  private async noteToFound(id: string): Promise<IReply> {
    const d = await this.take<ILeadData>('lead', id);
    const lead = d?.duplicateId ? await this.repos.leads.get(d.duplicateId) : null;
    if (!d || !lead) return STALE;
    const note = { at: this.change.stamp, text: `Заметка ${FROM_BOT}: ${d.raw}` };
    await this.repos.leads.save([patchLead(lead, {}, this.change, [note])]);
    return {
      screen: {
        text: 'Дописал в историю этого лида. Следующий шаг не менял.',
        buttons: [[ui.openApp('Открыть в CRM', this.o.origin, lead.id)]],
      },
      toast: 'Записано',
    };
  }

  // ---- Что присылать ----

  async notify(key: string): Promise<IReply> {
    const settings = await getUserSettings(this.o.db, this.who.ownerId);
    if (key === 'show') return { screen: ui.notifySettings(settings) };
    if (!Object.hasOwn(ui.NOTIFY_FLAGS, key)) return STALE;
    const { field } = ui.NOTIFY_FLAGS[key as keyof typeof ui.NOTIFY_FLAGS];
    const next = { ...settings, [field]: !settings[field] };
    await saveUserSettings(this.o.db, this.who.ownerId, next);
    return { screen: ui.notifySettings(next), toast: next[field] ? 'Включил' : 'Выключил' };
  }

  // ---- «Сегодня» ----

  async today(): Promise<IScreen> {
    const items = await loadToday(this.repos, this.clock, this.now);
    return ui.todayList(items.length ? await this.put('list', items) : '', items, 0, this.o.origin);
  }

  async todayAction(action: string, id: string, n: number): Promise<IReply> {
    if (action === 'new') return { screen: await this.today() };
    const items = await this.get<ITodayItem[]>('list', id);
    if (!items) return STALE;
    if (action === 'p') return { screen: ui.todayList(id, items, n, this.o.origin) };
    const item = items[n];
    if (!item) return STALE;
    const ref = `${id}:${n}`;
    if (item.kind === 'lead') return this.leadAction(action, item.id, ref);
    if (action === 'i') return { screen: ui.itemCard(ref, item) };
    return item.kind === 'task' ? this.taskAction(action, item) : this.renew(item);
  }

  private async leadAction(action: string, leadId: string, ref: string): Promise<IReply> {
    const lead = await this.repos.leads.get(leadId);
    if (!lead) return { toast: GONE };
    if (action === 'i')
      return { screen: ui.leadCard(ref, lead, this.stages, this.clock, this.o.origin) };
    if (action === 'ok') {
      const data: IStepData = { leadId, key: stepKey(lead), result: '', next: null };
      return { screen: ui.askResult(await this.put('step', data), lead) };
    }
    if (action !== 't') return STALE;
    const date = addDays(this.clock.today, 1);
    if (lead.nextDate !== date)
      await this.repos.leads.save([
        patchLead(lead, { nextDate: date }, this.change, [
          scheduleNote(date, lead.nextTime, this.change),
        ]),
      ]);
    return { screen: await this.today(), toast: 'Перенёс на завтра' };
  }

  private async taskAction(action: string, item: ITodayItem): Promise<IReply> {
    const { projects } = this.repos;
    const task = await projects.getTask(item.id);
    if (!task) return { toast: GONE };
    const patch =
      action === 'ok'
        ? { done: true }
        : action === 't'
          ? { due: addDays(this.clock.today, 1) }
          : null;
    if (!patch) return STALE;
    if (task.doneAt === null) {
      const p = task.projectId ? await projects.get(task.projectId) : null;
      const changed = patchTask(task, patch, p, this.now);
      await projects.saveTask(changed.task, changed.history, this.change.stamp, this.now);
    }
    return {
      screen: await this.today(),
      toast: patch.done ? 'Задача сделана' : 'Перенёс на завтра',
    };
  }

  private async renew(item: ITodayItem): Promise<IReply> {
    const old = await this.repos.extras.getRenewal(item.id);
    if (!old) return { toast: GONE };
    // второе нажатие на ту же кнопку не должно продлить ещё на год
    if (old.due !== item.due) return { screen: await this.today(), toast: 'Уже продлено' };
    const due = nextDue(old.due, old.period, this.clock.today);
    const [y, m, d] = due.split('-');
    await this.repos.extras.saveRenewal(
      { ...old, due },
      {
        text: `Продлено: ${old.title}, до ${d}.${m}.${y}`,
        stamp: this.change.stamp,
        now: this.now,
      },
    );
    return { screen: await this.today(), toast: `Продлено до ${shortDate(due)}.${y}` };
  }

  // ---- Закрытие шага ----

  async step(action: string, id: string, n: number): Promise<IReply> {
    const d = await this.get<IStepData>('step', id);
    if (!d) return STALE;
    const lead = await this.repos.leads.get(d.leadId);
    if (!lead) return { toast: GONE };
    if (stepKey(lead) !== d.key)
      return { screen: await this.today(), toast: 'Этот шаг уже закрыт или изменён в CRM' };

    if (action === 'b') return { screen: ui.askResult(id, lead) };
    if (action === 'ro') {
      await this.wait({ kind: 'result', id });
      return { screen: ui.askOwnResult(id) };
    }
    if (action === 'r') {
      const result = ui.picksFor(lead)[n];
      if (!result) return STALE;
      await this.save(id, { ...d, result });
      return { screen: ui.askNext(id, lead, result) };
    }
    if (!d.result) return { screen: ui.askResult(id, lead) };
    if (action === 'nb') return { screen: ui.askNext(id, lead, d.result) };
    if (action === 'no') {
      await this.wait({ kind: 'next', id });
      return { screen: ui.askOwnNext(id) };
    }
    if (action === 'n') return this.finishWithPick(id, lead, d.result, n);
    if (!d.next) return STALE;
    if (action === 'd' && ui.DAY_PICKS.some((x) => x.days === n))
      d.next.date = addDays(this.clock.today, n);
    else if (action !== 'ok') return STALE;
    return this.finish(id, lead, { result: d.result, next: d.next });
  }

  private finishWithPick(
    id: string,
    lead: TLeadRecord,
    result: string,
    n: number,
  ): Promise<IReply> | IReply {
    const pick = ui.NEXT_PICKS[n];
    if (!pick) return STALE;
    const { step, stage } = pick;
    return this.finish(id, lead, {
      result,
      ...(stage ? { stage } : {}),
      ...(step
        ? {
            next: {
              owner: step.owner,
              type: step.type,
              text: '',
              date: addDays(this.clock.today, step.days),
            },
          }
        : {}),
    });
  }

  private async finish(id: string, lead: TLeadRecord, raw: TCompleteStepInput): Promise<IReply> {
    const input = parseValue(completeStepSchema, raw);
    // забираем черновик: два быстрых нажатия закроют шаг один раз
    if (!(await this.take('step', id))) return STALE;
    await finishStep(this.repos, lead, input, this.change);
    return {
      screen: ui.stepSaved(lead, input, this.stages, this.clock, this.o.origin),
      toast: 'Записано',
    };
  }
}

const NOTHING_KNOWN = { cities: new Set<string>(), niches: new Set<string>() };

function leadInput(d: ILeadDraft) {
  return parseValue(leadCreateSchema, {
    name: d.name,
    phone: d.phone,
    city: d.city,
    niche: d.niche,
    links: d.links,
    ...(d.step
      ? {
          next: d.step.text,
          nextDate: d.step.date,
          nextTime: d.step.time,
          nextActionType: d.step.type,
          nextActionOwner: d.step.owner,
        }
      : {}),
  });
}

/** Одно событие от Telegram. Группы, каналы и сообщения других ботов пропускаем. */
export async function handleUpdate(o: IBotOptions, update: TTelegramUpdate): Promise<void> {
  const { message, callback_query: query } = update;
  const from = query?.from ?? message?.from;
  const chat = query ? query.message?.chat : message?.chat;
  if (!from || from.is_bot || (chat && chat.type !== 'private')) return;
  const bot = new Bot(o, from);
  if (query) return bot.press(query.id, query.data ?? '', query.message?.message_id);
  const { contact } = message!;
  const text = contact
    ? `${[contact.first_name, contact.last_name].filter(Boolean).join(' ')}, +${contact.phone_number.replace(/\D/g, '')}`
    : (message!.text ?? '').trim();
  try {
    await bot.message(text);
  } catch (err) {
    // заблокировал бота: слать больше некуда
    if (!(err instanceof TelegramError && err.code === HTTP_STATUS.FORBIDDEN))
      await bot.send({ text: err instanceof HttpError ? errorText(err) : FAILED });
    throw err;
  }
}
