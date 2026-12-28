import { expect, request, test } from '@playwright/test';
import { createLead, login, watchConsole } from './helpers';

const origin = 'http://localhost:8799';
const json = { 'Content-Type': 'application/json', Origin: origin };
const PHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';

test('ссылка для лида: слово вместо кода, переадресация, уведомление и карточка', async ({
  page,
  browser,
}, info) => {
  await login(page, { notify: true });
  const errors = watchConsole(page);
  const tag = info.project.name.startsWith('mobile') ? 'm' : 'd';
  const leadName = `Кофейня Зерно ${tag}`;
  const target = `https://demo.example.test/zerno-${tag}`;

  const leadId = await createLead(page, { name: leadName, stage: 'wrote' });
  const siteRes = await page.request.post('/api/v2/sites', {
    data: { title: `Демо ${tag}`, kind: 'demo', url: target, leadId },
    headers: json,
  });
  const siteId = ((await siteRes.json()) as { site: { id: string } }).site.id;

  // окно «Ссылка для лида»: слово, а не код
  await page.goto('/app/sites');
  await page.getByRole('button', { name: 'Ссылка для лида' }).first().click();
  const dialog = page.getByRole('dialog');
  const url = dialog.locator('b').first();
  await expect(url).toContainText('/d/');
  const link = (await url.textContent()) ?? '';
  expect(link).toMatch(/\/d\/kofeynya-zerno-?[a-z0-9-]*$/);
  expect(link.split('/d/')[1]).not.toMatch(/[A-Z]/);

  // меняем слово на своё
  const word = `zerno-${tag}-${Date.now().toString(36)}`;
  await dialog.getByRole('textbox').fill(word);
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(dialog.locator('b').first()).toContainText(`/d/${word}`);
  await page.keyboard.press('Escape');

  const anon = await request.newContext({ baseURL: origin });
  // робот превью и человек, вошедший в CRM, не считаются
  const bot = await anon.get(`/d/${word}`, {
    maxRedirects: 0,
    headers: { 'User-Agent': 'WhatsApp/2.23.20' },
  });
  expect(bot.status()).toBe(302);
  const mine = await page.request.get(`/d/${word}`, {
    maxRedirects: 0,
    headers: { 'User-Agent': PHONE_UA },
  });
  expect(mine.status()).toBe(302);
  const none = await page.request.get('/api/v2/demo/opens?from=0');
  expect(
    ((await none.json()) as { items: { siteId: string }[] }).items.filter(
      (o) => o.siteId === siteId,
    ),
  ).toHaveLength(0);

  const opensOfSite = async () => {
    const r = await page.request.get('/api/v2/demo/opens?from=0');
    return ((await r.json()) as { items: { siteId: string; leadId: string }[] }).items.filter(
      (o) => o.siteId === siteId,
    );
  };

  // робот под видом браузера только скачал ссылку (так делает Instagram): это не открытие
  const silent = await anon.get(`/d/${word}`, {
    maxRedirects: 0,
    headers: { 'User-Agent': PHONE_UA },
  });
  expect(silent.status()).toBe(200);
  expect(silent.headers()['referrer-policy']).toBe('no-referrer');
  expect(await opensOfSite()).toHaveLength(0);

  // лид открыл в своём браузере, без входа в CRM: попал на демо, открытие записано
  const guest = await browser.newContext({ userAgent: PHONE_UA });
  await guest.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }),
  );
  await guest.route(`${target}*`, (r) =>
    r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<h1>Демо</h1>' }),
  );
  const leadPage = await guest.newPage();
  const leadErrors = watchConsole(leadPage);
  await leadPage.goto(`${origin}/d/${word}`);
  await leadPage.waitForURL(target);
  await expect(leadPage.getByRole('heading', { name: 'Демо' })).toBeVisible();
  // повтор за несколько минут не считается
  await leadPage.goto(`${origin}/d/${word}`);
  await leadPage.waitForURL(target);
  expect(leadErrors).toEqual([]);
  await guest.close();
  const missing = await anon.get('/d/net-takogo-slova', {
    maxRedirects: 0,
    headers: { 'User-Agent': PHONE_UA },
  });
  expect(missing.status()).toBe(404);
  await anon.dispose();

  const mineOpens = await opensOfSite();
  expect(mineOpens).toHaveLength(1);
  expect(mineOpens[0]?.leadId).toBe(leadId);

  // CRM: уведомление, группа на «Сегодня», запись в карточке
  await page.goto('/app/');
  const toast = page.locator('div[data-leaving]');
  await expect(toast.first()).toContainText(leadName, { timeout: 10_000 });
  await expect(toast.first()).toContainText('открыл демо');
  await expect(page.getByRole('region', { name: 'Открыл демо' })).toContainText(leadName);
  await page.goto(`/app/?lead=${leadId}`);
  await expect(page.getByRole('status').filter({ hasText: 'Открыл демо 1 раз' })).toBeVisible();

  expect(errors).toEqual([]);
  await page.request.patch('/api/me/settings', { data: { notify: false }, headers: json });
});

test('HEAD-запрос не считается открытием, длинные имена не растягивают «Сайты»', async ({
  page,
}, info) => {
  await login(page);
  const tag = `h${info.project.name.startsWith('mobile') ? 'm' : 'd'}${Date.now().toString(36)}`;
  const leadId = await createLead(page, {
    name: `Очень длинное название кофейни у самого вокзала ${tag}`,
    stage: 'wrote',
  });
  const siteRes = await page.request.post('/api/v2/sites', {
    data: {
      title: `Демо с очень длинным названием для проверки переноса ${tag}`,
      kind: 'demo',
      url: `https://demo.example.test/${tag}`,
      leadId,
    },
    headers: json,
  });
  const siteId = ((await siteRes.json()) as { site: { id: string } }).site.id;
  const linkRes = await page.request.post('/api/v2/demo/links', {
    data: { siteId },
    headers: json,
  });
  const { slug } = (await linkRes.json()) as { slug: string };

  const anon = await request.newContext({ baseURL: origin });
  const head = await anon.head(`/d/${slug}`, {
    maxRedirects: 0,
    headers: { 'User-Agent': PHONE_UA },
  });
  expect(head.status()).toBe(302);
  await anon.dispose();
  const opens = await page.request.get('/api/v2/demo/opens?from=0');
  const mine = ((await opens.json()) as { items: { siteId: string }[] }).items.filter(
    (o) => o.siteId === siteId,
  );
  expect(mine).toHaveLength(0);

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/app/sites');
  await expect(page.getByRole('button', { name: 'Ссылка для лида' }).first()).toBeVisible();
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over).toBe(0);
});
