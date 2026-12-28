import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FUNNEL } from '../domain/funnel';
import { createSession, createUser, getUserSettings, saveUserSettings } from '../auth/store';
import { AUTH } from '../config/auth';
import { TELEGRAM } from '../config/telegram';
import { MS_PER_HOUR } from '../config/time';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import app from '../index';
import { createD1Repositories } from '../repositories/d1';
import type { IRepositories } from '../repositories/types';
import { createLead } from '../services/leadService';
import { createTask } from '../services/projectService';
import type { TLeadCreateInput } from '../validation/lead';
import { createTestDb } from '../testing/d1Shim';
import { webhookSecret } from './telegram';

const BASE = 'https://crm.test';
const TOKEN = '100200:test-token';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
/** Понедельник, 28 декабря 2026, 14:00 по Баку. */
const NOW = Date.UTC(2026, 11, 28, 10, 0);
/** Номера Telegram свои на каждый тест: предел запросов в минуту у каждого человека свой. */
let ZAUR = 500;
let IVAN = 0;

interface IMarkup {
  inline_keyboard?: {
    text: string;
    callback_data?: string;
    url?: string;
    web_app?: { url: string };
  }[][];
  keyboard?: { text: string }[][];
}
interface ICall {
  method: string;
  body: { text?: string; chat_id?: number; url?: string; reply_markup?: IMarkup };
}

let db: D1Database;
let env: Record<string, unknown>;
let calls: ICall[];
let failNext: Record<string, object>;
let hook: string;
let updateId: number;
let people: Record<'zaur' | 'ivan', { id: string; cookie: string; repos: IRepositories }>;

const person = async (login: string) => {
  const u = (await createUser(db, { login, passwordHash: HASH, mustChange: false }, Date.now()))!;
  const cookie = `${AUTH.COOKIE}=${await createSession(db, u.id, 'test', Date.now())}`;
  return { id: u.id, cookie, repos: createD1Repositories(db, u.id) };
};

const post = async (update: object, secret?: string) =>
  app.request(
    `${BASE}${TELEGRAM.WEBHOOK_PATH}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [TELEGRAM.SECRET_HEADER]: secret ?? (await webhookSecret(TOKEN)),
      },
      body: JSON.stringify({ update_id: ++updateId, ...update }),
    },
    env,
  );
const user = (id: number) => ({ id, is_bot: false, first_name: `Человек ${id}` });
const say = (text: string, id = ZAUR, over: object = {}) =>
  post({
    message: { message_id: 1, chat: { id, type: 'private' }, from: user(id), text, ...over },
  });
const pressData = (data: string, id = ZAUR) =>
  post({
    callback_query: {
      id: 'q',
      from: user(id),
      data,
      message: { message_id: 7, chat: { id, type: 'private' } },
    },
  });

/** Последний показанный экран: новое сообщение или правка старого. */
const screen = () => {
  const c = calls.filter((x) => /sendMessage|editMessageText/.test(x.method)).at(-1)!;
  return { text: c.body.text ?? '', buttons: (c.body.reply_markup?.inline_keyboard ?? []).flat() };
};
const button = (label: string): string => {
  const found = screen().buttons.find((x) => x.text.includes(label));
  if (!found?.callback_data)
    throw new Error(
      `нет кнопки «${label}»: ${screen()
        .buttons.map((x) => x.text)
        .join(' | ')}`,
    );
  return found.callback_data;
};
const press = (label: string, id = ZAUR) => pressData(button(label), id);
const toast = () => calls.filter((c) => c.method === 'answerCallbackQuery').at(-1)!.body.text;

const api = (method: string, path: string, cookie: string) =>
  app.request(
    `${BASE}${path}`,
    {
      method,
      headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookie },
      ...(method === 'POST' ? { body: '{}' } : {}),
    },
    env,
  );
const startLink = async (who: 'zaur' | 'ivan') => {
  const res = await api('POST', '/api/v2/telegram/link', people[who].cookie);
  expect(res.status).toBe(200);
  return new URL(((await res.json()) as { url: string }).url).searchParams.get('start')!;
};
const connect = async (who: 'zaur' | 'ivan', id: number) => {
  await say(`/start ${await startLink(who)}`, id);
  await press('Да, подключить', id);
};
const addLead = async (id: string, input: TLeadCreateInput, who: 'zaur' | 'ivan' = 'zaur') =>
  people[who].repos.leads.create(
    createLead(id, input, { now: NOW, stamp: '28.12.2026 10:00', stages: DEFAULT_FUNNEL }),
  );
const leads = (who: 'zaur' | 'ivan' = 'zaur') => people[who].repos.leads.list();
const history = async (id: string) =>
  (await people.zaur.repos.history.listByLead(id)).map((h) => h.text);

beforeEach(async () => {
  ZAUR += 10;
  IVAN = ZAUR + 1;
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  resetSchemaCache();
  db = await createTestDb();
  env = {
    DB: db,
    CRM_PASSWORD: 'x',
    TELEGRAM_BOT_TOKEN: TOKEN,
    ASSETS: { fetch: async () => new Response('page') },
  };
  await ensureSchema(db);
  calls = [];
  failNext = {};
  hook = '';
  updateId = 0;
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    const method = url.split('/').at(-1)!;
    const body = JSON.parse(init.body) as ICall['body'];
    calls.push({ method, body });
    const fail = failNext[method];
    if (fail) {
      delete failNext[method];
      return Response.json({ ok: false, ...fail });
    }
    if (method === 'setWebhook') hook = body.url ?? '';
    const result =
      method === 'getMe'
        ? { username: 'tamam_test_bot' }
        : method === 'getWebhookInfo'
          ? { url: hook }
          : true;
    return Response.json({ ok: true, result });
  });
  people = { zaur: await person('zaur'), ivan: await person('ivan') };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('вебхук', () => {
  it('без секрета и с чужим секретом не пускает, без ключа бота выключен', async () => {
    expect((await post({}, '')).status).toBe(401);
    expect((await post({}, 'чужой'.replace(/./g, 'a'))).status).toBe(401);
    env.TELEGRAM_BOT_TOKEN = undefined;
    expect((await post({})).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('мусор, группы и другие боты: ответ 200, действий нет', async () => {
    await connect('zaur', ZAUR);
    calls = [];
    expect((await post({ message: 'нет' })).status).toBe(200);
    await say('Кофейня', ZAUR, { chat: { id: -5, type: 'group' } });
    await say('Кофейня', ZAUR, { from: { ...user(ZAUR), is_bot: true } });
    expect(calls).toHaveLength(0);
  });

  it('повтор того же события ничего не делает второй раз', async () => {
    await connect('zaur', ZAUR);
    calls = [];
    await say('Кофейня Зерно');
    updateId -= 1;
    await say('Кофейня Зерно');
    expect(calls).toHaveLength(1);
  });
});

describe('подключение', () => {
  it('ссылка из CRM, подтверждение, статус и отключение', async () => {
    const code = await startLink('zaur');
    expect(hook).toBe(`${BASE}/tg/webhook`);
    await say(`/start ${code}`);
    expect(screen().text).toContain('<b>zaur</b>');
    await press('Да, подключить');
    expect(calls.some((c) => c.body.reply_markup?.keyboard)).toBe(true);
    const state = await (await api('GET', '/api/v2/telegram', people.zaur.cookie)).json();
    expect(state).toMatchObject({ ready: true, link: { name: `Человек ${ZAUR}` } });
    // код уже сгорел
    await pressData(`k:y:${code}`, IVAN);
    expect(screen().text).toContain('Ссылка уже не работает');
    await api('DELETE', '/api/v2/telegram', people.zaur.cookie);
    await say('Кофейня');
    expect(screen().text).toContain('не подключён к CRM');
  });

  it('кнопка «CRM» ставится один раз, лид открывается внутри Telegram, отключение её убирает', async () => {
    const menu = () => calls.filter((c) => c.method === 'setChatMenuButton');
    await connect('zaur', ZAUR);
    await say('Сегодня');
    await say('Сегодня');
    expect(menu().map((c) => c.body)).toEqual([
      {
        chat_id: ZAUR,
        menu_button: { type: 'web_app', text: 'CRM', web_app: { url: `${BASE}/tg/app` } },
      },
    ]);
    expect(screen().buttons.find((x) => x.text === 'Открыть CRM')?.web_app?.url).toBe(
      `${BASE}/tg/app`,
    );
    await addLead('a', { name: 'Анна', nextDate: '2026-12-28' });
    await say('Сегодня');
    await press('1');
    expect(screen().buttons.find((x) => x.text === 'Открыть в CRM')?.web_app?.url).toBe(
      `${BASE}/tg/app?lead=a`,
    );
    await api('DELETE', '/api/v2/telegram', people.zaur.cookie);
    expect(menu().at(-1)!.body).toEqual({ chat_id: ZAUR, menu_button: { type: 'default' } });
  });

  it('кнопку «CRM» поставить не вышло: бот отвечает, при следующем сообщении пробует снова', async () => {
    failNext.setChatMenuButton = { error_code: 400, description: 'Bad Request' };
    await connect('zaur', ZAUR);
    await say('Сегодня');
    expect(screen().text).toContain('дел нет');
    expect(calls.filter((c) => c.method === 'setChatMenuButton')).toHaveLength(2);
  });

  it('код живёт 10 минут', async () => {
    const code = await startLink('zaur');
    vi.setSystemTime(NOW + TELEGRAM.CODE_MS);
    await say(`/start ${code}`);
    expect(screen().text).toContain('Ссылка уже не работает');
  });

  it('бота включает только владелец, до этого остальным отказ', async () => {
    expect((await api('POST', '/api/v2/telegram/link', people.ivan.cookie)).status).toBe(503);
    await startLink('zaur');
    await startLink('ivan');
    expect(calls.filter((c) => c.method === 'setWebhook')).toHaveLength(1);
  });

  it('неверный ключ бота: понятная ошибка, ключ в журнал не попадает', async () => {
    failNext.getMe = { error_code: 401, description: 'Unauthorized' };
    const res = await api('POST', '/api/v2/telegram/link', people.zaur.cookie);
    expect(await res.json()).toMatchObject({ error: 'tg_bad_token' });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(TOKEN);
  });

  it('посторонний ничего не видит и не меняет, закрытый вход отключает бота', async () => {
    await connect('zaur', ZAUR);
    await say('Сегодня', IVAN);
    expect(screen().text).toContain('не подключён к CRM');
    await db.prepare('UPDATE users SET disabled = 1 WHERE id = ?').bind(people.zaur.id).run();
    await say('Кофейня Зерно');
    expect(screen().text).toContain('не подключён к CRM');
    expect(await leads()).toHaveLength(0);
  });

  it('/stop отключает после подтверждения', async () => {
    await connect('zaur', ZAUR);
    await say('/stop');
    await press('Отключить');
    await say('Сегодня');
    expect(screen().text).toContain('не подключён к CRM');
  });
});

describe('новый лид', () => {
  beforeEach(() => connect('zaur', ZAUR));

  it('сначала показывает, потом добавляет, два нажатия дают одного лида', async () => {
    await say('Кофейня <Зерно>, Марина, +7 900 000-00-12, 8 900 000-00-13, позвонить завтра в 12');
    expect(screen().text).toContain('Кофейня &lt;Зерно&gt;');
    expect(await leads()).toHaveLength(0);
    const add = button('Добавить');
    await Promise.all([pressData(add), pressData(add)]);
    const [lead, ...others] = await leads();
    expect(others).toHaveLength(0);
    expect(lead).toMatchObject({
      name: 'Кофейня <Зерно>',
      phone: '+7 900 000-00-12',
      stage: 'new',
      nextActionType: 'call',
      nextDate: '2026-12-29',
      nextTime: '12:00',
      extra: { contacts: [{ phone: '79000000013', label: 'Дополнительный' }] },
    });
    expect(await history(lead!.id)).toEqual(['Лид создан из Telegram', 'Заметка: Марина']);
    expect(await leads('ivan')).toHaveLength(0);
  });

  it('«Изменить»: имя текстом, шаг кнопкой, телефон с ошибкой переспрашивает', async () => {
    await say('Кофейня');
    await press('Изменить');
    await press('Имя');
    await say('Кофейня Зерно');
    await press('Изменить');
    await press('Телефон');
    await say('потом спрошу');
    expect(screen().text).toContain('Не вижу номера');
    await say('89000000012');
    await press('Изменить');
    await press('Шаг');
    await press('Написать завтра');
    await press('Добавить');
    expect((await leads())[0]).toMatchObject({
      name: 'Кофейня Зерно',
      phone: '+7 900 000-00-12',
      nextActionType: 'message',
      nextDate: '2026-12-29',
    });
  });

  it('без названия спрашивает имя', async () => {
    await say('+7 900 000-00-12');
    expect(screen().text).toContain('как назвать');
    await say('Марина');
    await press('Добавить');
    expect((await leads())[0]).toMatchObject({ name: 'Марина', phone: '+7 900 000-00-12' });
  });

  it('такой номер уже есть: не создаёт, дописывает или создаёт по кнопке', async () => {
    await addLead('old', { name: 'Старый лид', phone: '8 900 000 00 12' });
    await say('Кофейня, 89000000012');
    await press('Добавить');
    expect(screen().text).toContain('Старый лид');
    expect(await leads()).toHaveLength(1);
    await press('Дописать к нему');
    expect(await leads()).toHaveLength(1);
    expect(await history('old')).toContain('Заметка из Telegram: Кофейня, 89000000012');
    await say('Кофейня, 89000000012');
    await press('Добавить');
    await press('Всё равно создать');
    expect(await leads()).toHaveLength(2);
  });

  it('чужой черновик и устаревшая кнопка не срабатывают', async () => {
    await connect('ivan', IVAN);
    await say('Кофейня');
    const add = button('Добавить');
    await pressData(add, IVAN);
    expect(toast()).toContain('устарела');
    expect([...(await leads()), ...(await leads('ivan'))]).toHaveLength(0);
    await press('Не добавлять');
    await pressData(add);
    expect(await leads()).toHaveLength(0);
  });

  it('контакт из телефонной книги и голосовое', async () => {
    await say('', ZAUR, { contact: { phone_number: '79000000012', first_name: 'Марина' } });
    await press('Добавить');
    expect((await leads())[0]).toMatchObject({ name: 'Марина', phone: '+7 900 000-00-12' });
    await say('', ZAUR, { text: undefined, voice: {} });
    expect(screen().text).toContain('только текст');
  });
});

describe('«Сегодня»', () => {
  beforeEach(() => connect('zaur', ZAUR));

  it('просрочено, на сегодня, ожидание, задачи и продления; чужое, завтрашнее и пауза не видны', async () => {
    await addLead('late', { name: 'Поздний', nextDate: '2026-12-25' });
    await addLead('hour', { name: 'Утренний', nextDate: '2026-12-28', nextTime: '09:00' });
    await addLead('now', { name: 'Сегодняшний', nextDate: '2026-12-28', nextTime: '18:00' });
    await addLead('wait', { name: 'Молчун', nextDate: '2026-12-28', nextActionOwner: 'client' });
    await addLead('next', { name: 'Завтрашний', nextDate: '2026-12-29' });
    await addLead('off', { name: 'Пауза', nextDate: '2026-12-25', stage: 'pause' });
    await addLead('alien', { name: 'Чужой', nextDate: '2026-12-25' }, 'ivan');
    const task = createTask({ title: 'Счёт', due: '2026-12-28' }, null, NOW, () => 'task');
    await people.zaur.repos.projects.saveTask(task, [], '', NOW);
    await people.zaur.repos.extras.saveRenewal(RENEWAL, null);
    await say('Сегодня');
    const { text } = screen();
    const order = ['Поздний', 'Утренний', 'Сегодняшний', 'Молчун', 'Счёт', 'Домен'];
    expect(order.map((x) => text.indexOf(x))).toEqual(
      order.map((x) => text.indexOf(x)).sort((a, b) => a - b),
    );
    expect(text).toContain('Сегодня: 6');
    expect(text).toContain('просрочено 3 дня');
    for (const x of ['Завтрашний', 'Пауза', 'Чужой']) expect(text).not.toContain(x);

    // продлить два раза по одной кнопке: срок сдвигается один раз
    await press('6');
    const renew = button('Продлил');
    await pressData(renew);
    await pressData(renew);
    expect(toast()).toBe('Уже продлено');
    expect((await people.zaur.repos.extras.getRenewal('ren'))!.due).toBe('2027-12-30');

    await press('5');
    await press('Готово');
    expect((await people.zaur.repos.projects.getTask('task'))!.doneAt).toBe(NOW);
  });

  it('пустой список и длинный по страницам', async () => {
    await say('Сегодня');
    expect(screen().text).toContain('дел нет');
    for (let i = 1; i <= 12; i++)
      await addLead(`l${i}`, { name: `Лид ${i}`, nextDate: '2026-12-28' });
    await say('Сегодня');
    expect(screen().text).not.toContain('11.');
    await press('Дальше');
    expect(screen().text).toContain('12.');
    expect(screen().buttons.map((x) => x.text)).toEqual(['11', '12', 'Назад', 'Открыть CRM']);
  });

  it('«На завтра» переносит шаг и остаётся в истории', async () => {
    await addLead('a', { name: 'Анна', nextDate: '2026-12-28', phone: '+7 900 000-00-12' });
    await say('Сегодня');
    await press('1');
    expect(screen().buttons.find((x) => x.text === 'WhatsApp')?.url).toBe(
      'https://wa.me/79000000012',
    );
    await press('На завтра');
    expect((await leads())[0]!.nextDate).toBe('2026-12-29');
    expect(await history('a')).toContain('Запланировано на 29.12');
  });
});

describe('закрытие шага', () => {
  const open = async () => {
    await say('Сегодня');
    await press('1');
    await press('Готово');
  };
  beforeEach(async () => {
    await connect('zaur', ZAUR);
    await addLead('a', { name: 'Анна', nextDate: '2026-12-28', nextActionType: 'call' });
  });

  it('кнопками: итог, новый шаг, касание; старая кнопка второй раз не закроет', async () => {
    await open();
    expect(screen().buttons.map((x) => x.text)).toContain('✏️ Свой вариант');
    await press('Созвонились');
    const next = button('Жду ответа');
    await Promise.all([pressData(next), pressData(next)]);
    expect((await leads())[0]).toMatchObject({
      nextDate: '2026-12-29',
      nextActionType: 'followup',
      waitingSince: NOW,
    });
    expect((await history('a')).filter((x) => x.startsWith('✓ Сделано'))).toHaveLength(1);
    expect(await people.zaur.repos.touches.since(0)).toHaveLength(1);
  });

  it('свой итог и свой шаг: показывает, что понял, и пишет после «Записать»', async () => {
    await open();
    await press('Свой вариант');
    await say('Попросил перезвонить после праздников');
    expect(screen().text).toContain('Что дальше');
    await press('Свой вариант');
    await say('Отправить КП в пятницу в 15');
    expect(screen().text).toContain('пт 01.01, 15:00');
    await press('Записать');
    expect((await leads())[0]).toMatchObject({
      next: 'Отправить КП',
      nextDate: '2027-01-01',
      nextTime: '15:00',
    });
    const [, done, step] = await history('a');
    expect(done).toBe('✓ Сделано: Созвон до 28.12. Итог: Попросил перезвонить после праздников');
    expect(step).toContain('Отправить КП до 01.01 15:00');
  });

  it('свой шаг без дня: спрашивает день', async () => {
    await open();
    await press('Созвонились');
    await press('Свой вариант');
    await say('подготовить смету');
    await press('Через неделю');
    expect((await leads())[0]).toMatchObject({ next: 'Подготовить смету', nextDate: '2027-01-04' });
  });

  it('передумал писать: «Сегодня» снимает ожидание, через полчаса текст снова лид', async () => {
    await open();
    await press('Свой вариант');
    await say('Сегодня');
    await say('Кофейня Зерно');
    expect(screen().text).toContain('Добавить лида?');
    await open();
    await press('Свой вариант');
    vi.setSystemTime(NOW + MS_PER_HOUR);
    await say('Кофейня Зерно');
    expect(screen().text).toContain('Добавить лида?');
  });

  it('шаг уже поменяли в CRM: старая кнопка не затирает', async () => {
    await open();
    await press('Созвонились');
    const next = button('Без шага');
    const [lead] = await leads();
    await people.zaur.repos.leads.save([
      { record: { ...lead!, next: 'Новое', nextDate: '2026-12-30' }, history: [] },
    ]);
    await pressData(next);
    expect(toast()).toContain('изменён в CRM');
    expect((await leads())[0]!.next).toBe('Новое');
  });

  it('пауза меняет стадию и убирает шаг', async () => {
    await open();
    await press('Думает');
    await press('В паузу');
    expect((await leads())[0]).toMatchObject({ stage: 'pause', nextDate: '' });
  });
});

describe('надёжность', () => {
  it('слишком частые сообщения одного человека пропускаются', async () => {
    for (let i = 0; i < TELEGRAM.RATE_PER_MINUTE + 5; i++) await say('привет');
    expect(calls).toHaveLength(TELEGRAM.RATE_PER_MINUTE);
  });

  it('экран не изменить: приходит новым сообщением; сбой не оставляет кнопку без ответа', async () => {
    await connect('zaur', ZAUR);
    await say('Кофейня');
    failNext.editMessageText = { error_code: 400, description: "message can't be edited" };
    await press('Изменить');
    expect(calls.at(-1)!.method).toBe('sendMessage');
    failNext.editMessageText = { error_code: 400, description: 'message is not modified' };
    const before = calls.length;
    await press('Назад');
    expect(calls.slice(before).map((c) => c.method)).toEqual([
      'answerCallbackQuery',
      'editMessageText',
    ]);
  });

  it('данные кнопок помещаются в 64 байта, миграция совпадает со схемой', async () => {
    await connect('zaur', ZAUR);
    await addLead('x'.repeat(120), { name: 'Старый id', nextDate: '2026-12-28' });
    await say('Сегодня');
    await press('1');
    const all = calls.flatMap((c) => (c.body.reply_markup?.inline_keyboard ?? []).flat());
    for (const b of all)
      expect(new TextEncoder().encode(b.callback_data ?? '').length).toBeLessThanOrEqual(64);

    const moduleName = 'node:fs';
    const { readFileSync } = (await import(/* @vite-ignore */ moduleName)) as {
      readFileSync: (path: string, enc: 'utf8') => string;
    };
    // колонки из следующих миграций SQLite дописывает в конец таблицы
    const added = ["menu_url TEXT NOT NULL DEFAULT ''", 'blocked INTEGER NOT NULL DEFAULT 0'];
    const names = ['1400_telegram', '1700_telegram_menu', '1930_telegram_notify'];
    const read = (dir: string, end: string) =>
      names.map((n) => readFileSync(`migrations/${dir}20261228${n}${end}`, 'utf8')).join('\n');
    const up = read('', '.sql');
    const down = read('down/', '.down.sql');
    for (const column of added) expect(up).toContain(`ADD COLUMN ${column}`);
    const { results } = await db
      .prepare("SELECT name, sql FROM sqlite_master WHERE name LIKE '%tg_%' AND sql IS NOT NULL")
      .all<{ name: string; sql: string }>();
    expect(results).toHaveLength(7);
    const flat = (x: string) => x.replace(/IF NOT EXISTS /g, '').replace(/\s+/g, ' ');
    for (const r of results) {
      const created = added.reduce((sql, c) => sql.replace(`, ${c}`, ''), flat(r.sql));
      expect(flat(up)).toContain(created);
      if (r.name.startsWith('tg_')) expect(down).toContain(`DROP TABLE IF EXISTS ${r.name};`);
    }
  });
});

const RENEWAL = {
  id: 'ren',
  projectId: null,
  title: 'Домен',
  due: '2026-12-30',
  amount: 1500,
  payer: 'me' as const,
  period: 'year' as const,
  remindDays: 7,
  created: 1,
};

describe('что присылать', () => {
  it('переключается в боте и сохраняется, время «Сегодня» идёт по часам человека', async () => {
    await connect('zaur', ZAUR);
    await say('/notify');
    expect(screen().text).toContain('Что присылать');
    await press('Лид открыл демо');
    expect(toast()).toBe('Выключил');
    const saved = await getUserSettings(db, people.zaur.id);
    expect(saved).toMatchObject({ tgDemo: false, tgDigest: true, tgSteps: true });
    await pressData('n:toString');
    expect(toast()).toContain('устарела');

    // в Баку 14:00, во Владивостоке 20:00: шаг на 18:00 там уже просрочен
    await addLead('a', { name: 'Зерно', nextDate: '2026-12-28', nextTime: '18:00' });
    await say('Сегодня');
    expect(screen().text).toContain('На сегодня');
    await saveUserSettings(db, people.zaur.id, { ...saved, tz: 'Asia/Vladivostok' });
    await say('Сегодня');
    expect(screen().text).toContain('Просрочено');
  });
});
