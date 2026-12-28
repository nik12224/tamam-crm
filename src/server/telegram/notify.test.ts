import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FUNNEL } from '../domain/funnel';
import { createUser, saveUserSettings } from '../auth/store';
import { findLink, setBlocked } from '../auth/telegramStore';
import { MS_PER_MINUTE } from '../config/time';
import { NOTIFY } from '../config/telegram';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { normalizeSettings } from '../domain/userSettings';
import worker from '../index';
import { createD1Repositories } from '../repositories/d1';
import { createLead } from '../services/leadService';
import { createTestDb } from '../testing/d1Shim';
import type { TLeadCreateInput } from '../validation/lead';
import { webhookSecret } from '../routes/telegram';

const TOKEN = '100200:test-token';
const ORIGIN = 'https://crm.test';
/** 09:00 по Баку, 28 декабря 2026. */
const NINE = Date.UTC(2026, 11, 28, 5, 0);
const DAY = '2026-12-28';

interface ISent {
  chat_id: number;
  text: string;
  disable_notification: boolean;
  reply_markup: {
    inline_keyboard: {
      text: string;
      callback_data?: string;
      url?: string;
      web_app?: { url: string };
    }[][];
  };
}
let db: D1Database;
let env: never;
let sent: ISent[];
let fail: { error_code: number; description: string } | null;
const ids: Record<string, string> = {};

const at = (hhmm: string, day = DAY) => vi.setSystemTime(new Date(`${day}T${hhmm}:00+04:00`));
const tick = () => worker.scheduled({} as ScheduledController, env);
const settings = (login: string, patch: object) =>
  saveUserSettings(db, ids[login]!, normalizeSettings(patch));
const lead = (id: string, input: TLeadCreateInput, login = 'zaur') =>
  createD1Repositories(db, ids[login]!).leads.create(
    createLead(id, input, { now: NINE, stamp: '28.12.2026 09:00', stages: DEFAULT_FUNNEL }),
  );
const call = (time: string, over: object = {}): TLeadCreateInput => ({
  name: 'Кофейня Зерно',
  phone: '+7 900 000-00-12',
  next: 'обсудить меню',
  nextDate: DAY,
  nextTime: time,
  nextActionType: 'call',
  ...over,
});
const open = (site: string, leadId: string | null, when: number, login = 'zaur') =>
  db
    .prepare('INSERT INTO demo_opens (owner_id, site_id, lead_id, at) VALUES (?, ?, ?, ?)')
    .bind(ids[login], site, leadId, when)
    .run();
const buttons = (m = sent.at(-1)!) => m.reply_markup.inline_keyboard.flat();

beforeEach(async () => {
  vi.useFakeTimers({ now: NINE, toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  resetSchemaCache();
  db = await createTestDb();
  await ensureSchema(db);
  env = { DB: db, CRM_PASSWORD: 'x', TELEGRAM_BOT_TOKEN: TOKEN } as never;
  sent = [];
  fail = null;
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    if (!url.endsWith('/sendMessage')) return Response.json({ ok: true, result: true });
    if (fail) return Response.json({ ok: false, ...fail });
    sent.push(JSON.parse(init.body) as ISent);
    return Response.json({ ok: true, result: {} });
  });
  for (const [i, login] of ['zaur', 'ivan'].entries()) {
    const u = await createUser(db, { login, passwordHash: 'x', mustChange: false }, NINE);
    ids[login] = u!.id;
    await db
      .prepare('INSERT INTO tg_links (owner_id, tg_user_id, menu_url, created) VALUES (?, ?, ?, ?)')
      .bind(u!.id, 100 + i, i ? '' : `${ORIGIN}/tg/app`, 1)
      .run();
  }
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('утренняя сводка', () => {
  it('приходит один раз в своё время, считает просроченное и называет первое дело', async () => {
    await lead('a', call('12:00'));
    await lead('b', call('', { name: 'Мотор', phone: '', nextDate: '2026-12-27' }));
    at('08:59');
    await tick();
    expect(sent).toHaveLength(0);
    at('09:00');
    await tick();
    at('09:01');
    await tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ chat_id: 100, disable_notification: false });
    expect(sent[0]!.text).toContain('Доброе утро. Сегодня 1 дело, 1 просрочено.');
    expect(sent[0]!.text).toContain('Первое по времени: Кофейня Зерно');
    expect(buttons().map((b) => b.text)).toEqual(['Показать дела', 'Что присылать']);
  });

  it('молчит, если дел нет, если выключена и если опоздала больше чем на час', async () => {
    await tick();
    expect(sent).toHaveLength(0);
    await lead('a', call('', {}), 'ivan');
    await settings('ivan', { tgDigest: false });
    at('09:05');
    await tick();
    await settings('ivan', { tgDigest: true });
    at('10:00');
    await tick();
    expect(sent).toHaveLength(0);
  });

  it('идёт по часам человека, а не по часам CRM', async () => {
    await lead('a', call('', {}), 'ivan');
    await settings('ivan', { tz: 'Europe/Moscow' });
    await tick();
    expect(sent).toHaveLength(0);
    at('10:00'); // в Москве 09:00
    await tick();
    expect(sent.map((m) => m.chat_id)).toEqual([101]);
  });

  it('кто раньше выключил уведомления в CRM, тому бот сам не пишет', async () => {
    await lead('a', call('09:05'));
    await settings('zaur', { notify: false });
    await tick();
    expect(sent).toHaveLength(0);
  });
});

describe('напоминание о шаге', () => {
  it('приходит за 10 минут, один раз, с рабочими кнопками', async () => {
    await lead('a', call('15:00'));
    at('14:49');
    await tick();
    expect(sent).toHaveLength(0);
    at('14:50');
    await tick();
    await tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain('Созвон: обсудить меню, сегодня 15:00');
    expect(buttons().map((b) => b.text)).toEqual([
      'Готово',
      'На завтра',
      'WhatsApp',
      'Открыть в CRM',
      'К списку «Сегодня»',
    ]);
    expect(buttons().find((b) => b.web_app)?.web_app?.url).toBe(`${ORIGIN}/tg/app?lead=a`);

    // «На завтра» прямо из напоминания переносит шаг
    const data = buttons().find((b) => b.text === 'На завтра')!.callback_data;
    const res = await worker.request(
      `${ORIGIN}/tg/webhook`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Bot-Api-Secret-Token': await webhookSecret(TOKEN),
        },
        body: JSON.stringify({
          update_id: 1,
          callback_query: {
            id: 'q',
            from: { id: 100, is_bot: false, first_name: 'З' },
            data,
            message: { message_id: 1, chat: { id: 100, type: 'private' } },
          },
        }),
      },
      env,
    );
    expect(res.status).toBe(200);
    const moved = await createD1Repositories(db, ids.zaur!).leads.get('a');
    expect(moved?.nextDate).toBe('2026-12-29');
  });

  it('не приходит: ждём клиента, пауза, чужой час, слишком поздно, выключено', async () => {
    at('14:55');
    await lead('wait', call('15:00', { phone: '', nextActionOwner: 'client' }));
    await lead('pause', call('15:00', { phone: '', stage: 'pause' }));
    await lead('late', call('14:39', { phone: '' }));
    await lead('later', call('15:06', { phone: '' }));
    await lead('off', call('15:00'), 'ivan');
    await settings('ivan', { tgSteps: false });
    await tick();
    expect(sent).toHaveLength(0);
  });

  it('шаг сразу после полуночи: напоминание приходит накануне', async () => {
    await lead('a', call('00:05', { nextDate: '2026-12-29' }));
    at('23:56');
    await tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain('завтра 00:05');
  });
});

describe('открыли демо', () => {
  it('приходит только хозяину, один раз в день, ночью без звука', async () => {
    await lead('a', call('', { nextDate: '' }));
    at('22:30');
    const now = Date.now();
    await open('s1', 'a', now - MS_PER_MINUTE);
    await open('old', 'a', now - NOTIFY.DEMO_FRESH_MS - MS_PER_MINUTE);
    await tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ chat_id: 100, disable_notification: true });
    expect(sent[0]!.text).toBe(
      '<b>Кофейня Зерно</b>\nОткрыли демо в 22:29. Хороший момент написать.',
    );
    at('22:45');
    await open('s1', 'a', Date.now());
    await tick();
    expect(sent).toHaveLength(1);
  });

  it('имя лида экранируется, чужой лид не подставляется', async () => {
    await lead('x', call('', { name: '<b>Иван</b>', nextDate: '' }), 'ivan');
    await open('s1', 'x', NINE);
    await open('s2', 'x', NINE, 'ivan');
    await tick();
    expect(sent.find((m) => m.chat_id === 100)!.text).toContain('<b>Демо</b>');
    expect(sent.find((m) => m.chat_id === 101)!.text).toContain('&lt;b&gt;Иван');
  });
});

describe('сбои', () => {
  it('Telegram не ответил: повторяет на следующей минуте, но не больше трёх раз', async () => {
    await lead('a', call('15:00'));
    fail = { error_code: 500, description: 'oops' };
    at('14:50');
    await tick();
    fail = null;
    await tick(); // та же минута: ещё рано
    expect(sent).toHaveLength(0);
    at('14:51');
    await tick();
    expect(sent).toHaveLength(1);

    await lead('b', call('16:00', { phone: '' }));
    fail = { error_code: 500, description: 'oops' };
    for (const t of ['15:50', '15:51', '15:52']) {
      at(t);
      await tick();
    }
    fail = null;
    at('15:53');
    await tick();
    expect(sent).toHaveLength(1);
  });

  it('человек остановил бота: больше не пишем, пока он сам не вернётся', async () => {
    await lead('a', call('09:05'));
    fail = { error_code: 403, description: 'bot was blocked by the user' };
    await tick();
    expect((await findLink(db, 100, NINE))?.blocked).toBe(true);
    fail = null;
    at('09:02');
    await tick();
    expect(sent).toHaveLength(0);
    await setBlocked(db, ids.zaur!, false);
    await tick();
    expect(sent.length).toBeGreaterThan(0);
  });

  it('за одну проверку не больше предела, остальное на следующей', async () => {
    at('14:50');
    for (let i = 0; i < NOTIFY.PER_RUN + 2; i += 1)
      await lead(`l${i}`, call('15:00', { phone: '' }));
    await tick();
    expect(sent).toHaveLength(NOTIFY.PER_RUN);
    await tick();
    expect(sent).toHaveLength(NOTIFY.PER_RUN + 2);
  });

  it('без ключа бота ничего не делает, без таблиц создаёт их сам', async () => {
    await worker.scheduled({} as ScheduledController, { DB: db } as never);
    resetSchemaCache();
    const empty = await createTestDb();
    await worker.scheduled(
      {} as ScheduledController,
      { DB: empty, TELEGRAM_BOT_TOKEN: TOKEN } as never,
    );
    expect(await findLink(empty, 1, NINE)).toBeNull();
    expect(sent).toHaveLength(0);
  });
});
