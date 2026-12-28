import { expect, test, type Page } from '@playwright/test';
import { createLead, login, today, watchConsole } from './helpers';

/** Подмена скрипта Telegram: записывает вызовы, тему и «Назад» можно менять из проверки. */
const FAKE_TELEGRAM = `
  const calls = [];
  const events = {};
  let back = null;
  window.tg = { calls, back: () => back && back(), theme: (t) => { app.colorScheme = t; events.themeChanged(); } };
  const log = (name) => (...args) => { calls.push([name, ...args]); };
  const app = {
    platform: 'ios',
    colorScheme: 'dark',
    BackButton: { show: log('back.show'), hide: log('back.hide'), onClick: (f) => { back = f; }, offClick: () => { back = null; } },
    isVersionAtLeast: () => true,
    onEvent: (name, f) => { events[name] = f; },
  };
  for (const m of ['ready', 'expand', 'disableVerticalSwipes', 'setHeaderColor', 'setBackgroundColor', 'setBottomBarColor', 'openLink', 'openTelegramLink'])
    app[m] = log(m);
  window.Telegram = { WebApp: app };
`;
const HASH = '#tgWebAppData=test&tgWebAppVersion=9.1';
type TFake = { tg: { calls: unknown[][]; back(): void; theme(t: string): void } };
const calls = (page: Page, name: string) =>
  page.evaluate((n) => (window as unknown as TFake).tg.calls.filter((c) => c[0] === n), name);
const last = async (page: Page) =>
  (await page.evaluate(() => (window as unknown as TFake).tg.calls))
    .filter((c) => String(c[0]).startsWith('back.'))
    .at(-1)?.[0];
const back = (page: Page) => page.evaluate(() => (window as unknown as TFake).tg.back());
const fakeScript = (page: Page) =>
  page.route('https://telegram.org/js/**', (r) =>
    r.fulfill({ contentType: 'text/javascript', body: FAKE_TELEGRAM }),
  );

test('внутри Telegram: его тема, «Назад», ссылки и файлы', async ({ page }) => {
  await login(page);
  const phone = test.info().project.name === 'mobile-390';
  const name = `Телеграм ${test.info().project.name}`;
  const id = await createLead(page, {
    name,
    phone: phone ? '+7 900 000-71-01' : '+7 900 000-71-02',
    links: ['https://t.me/test_lead', 'https://example.com/shop'],
    next: 'Написать',
    nextDate: today(),
  });
  await fakeScript(page);
  const errors = watchConsole(page);
  await page.goto(`/app/${HASH}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // тема Telegram, хотя система светлая; шапка Telegram в цвет CRM
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect((await calls(page, 'setHeaderColor')).at(-1)).toEqual(['setHeaderColor', '#071326']);
  expect(await calls(page, 'ready')).toHaveLength(1);
  await expect.poll(() => last(page)).toBe('back.hide');
  await page.screenshot({ path: test.info().outputPath('today-dark.png') });
  await page.evaluate(() => (window as unknown as TFake).tg.theme('light'));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  // «Назад» сначала закрывает карточку, потом возвращает на прошлый экран
  await page.getByRole('link', { name: 'Воронка' }).first().click();
  await expect(page).toHaveURL(/\/app\/board/);
  await expect.poll(() => last(page)).toBe('back.show');
  await page.goto(`/app/leads?lead=${id}`);
  const card = page.getByRole('dialog');
  await expect(card.getByText(name).first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('card.png') });

  // ссылки открывает сам Telegram, новых вкладок нет
  await card.getByRole('link', { name: 'Открыть Telegram' }).first().click();
  expect(await calls(page, 'openTelegramLink')).toEqual([
    ['openTelegramLink', 'https://t.me/test_lead'],
  ]);
  expect(page.context().pages()).toHaveLength(1);

  await back(page);
  await expect(card).toBeHidden();
  await expect(page).toHaveURL(/\/app\/leads$/);
  await back(page);
  await expect(page).not.toHaveURL(/\/app\/leads/);

  // файл в Telegram не сохранить: говорим, что делать
  await page.goto('/app/data');
  await page.getByRole('button', { name: 'Скачать файл' }).click();
  await expect(page.getByText('Откройте CRM в браузере')).toBeVisible();
  expect(errors).toEqual([]);
});

test('скрипт Telegram недоступен: CRM всё равно открывается', async ({ page }) => {
  await login(page);
  await page.route('https://telegram.org/js/**', (r) => r.abort());
  await page.goto(`/app/${HASH}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('в обычном браузере скрипт Telegram не грузится', async ({ page }) => {
  await login(page);
  const asked: string[] = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.goto('/app/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(asked.filter((u) => u.includes('telegram.org'))).toEqual([]);
});

test('страница входа из Telegram: вход, отказы и смена человека', async ({ page }) => {
  await login(page);
  await fakeScript(page);
  let reply: { status: number; json: object } = { status: 200, json: { ok: true } };
  const sent: { switchUser: boolean; initData: string }[] = [];
  await page.route('**/api/tg/login', (r) => {
    sent.push(r.request().postDataJSON() as (typeof sent)[number]);
    return r.fulfill(reply);
  });
  const title = page.getByRole('heading', { level: 1 });
  const open = async (status: number, json: object) => {
    reply = { status, json };
    await page.goto('about:blank');
    await page.goto(`/tg/app?lead=abc${HASH}`);
  };

  await open(403, { error: 'tg_not_linked' });
  await expect(title).toHaveText('Telegram не подключён');
  await page.screenshot({ path: test.info().outputPath('not-linked.png') });
  await open(401, { error: 'tg_expired' });
  await expect(title).toHaveText('Откройте CRM заново');
  await page.goto('/tg/app');
  await expect(title).toHaveText('Откройте CRM из бота');

  await open(409, { error: 'tg_other_user', details: { current: 'ivan', next: 'zaur' } });
  await expect(title).toHaveText('Сменить человека?');
  await page.screenshot({ path: test.info().outputPath('switch.png') });
  reply = { status: 200, json: { ok: true } };
  await page.getByRole('button', { name: 'Открыть «zaur»' }).click();
  await expect(page).toHaveURL(/\/app\/leads\?lead=abc/);
  expect(sent.at(-1)).toEqual({ initData: 'test', switchUser: true });
});
