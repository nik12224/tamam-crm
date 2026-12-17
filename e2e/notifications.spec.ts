import { expect, test } from '@playwright/test';
import { createLead, login, today, watchConsole } from './helpers';

const json = { 'Content-Type': 'application/json' };
const p2 = (n: number) => String(n).padStart(2, '0');

test('помощник: сводка, напоминание, колокольчик, свои название и имя', async ({ page }, info) => {
  await login(page, { notify: true });
  const errors = watchConsole(page);
  const assistant = `Ася ${info.project.name.startsWith('mobile') ? 'м' : 'д'}`;
  const saved = await page.request.patch('/api/me/settings', {
    data: {
      notify: true,
      reminders: true,
      digestTime: '00:00',
      assistantName: assistant,
      brandName: 'Моя студия',
    },
    headers: {
      ...json,
      Origin: new URL(page.url() === 'about:blank' ? 'http://localhost:8799' : page.url()).origin,
    },
  });
  expect(saved.ok()).toBe(true);

  // шаг через 5 минут: напоминание приходит за 10
  const soon = new Date(Date.now() + 5 * 60_000);
  const name = `Тест Напоминание ${info.project.name}`;
  await createLead(page, {
    name,
    next: 'обсудить демо',
    nextDate: today(),
    nextTime: `${p2(soon.getHours())}:${p2(soon.getMinutes())}`,
    nextActionType: 'call',
  });

  await page.goto('/app/');
  // всплывающее окно: имя помощника, «печатает», затем текст
  const toast = page.locator('div[data-leaving]');
  await expect(toast.first()).toContainText(assistant);
  await expect(toast.first()).toContainText('Тест Напоминание', { timeout: 8000 });
  // уведомления идут по одному: закрываем, пока не кончатся
  await expect(async () => {
    if (await toast.count()) await toast.getByRole('button', { name: 'Закрыть' }).first().click();
    await expect(toast).toHaveCount(0, { timeout: 1500 });
  }).toPass({ timeout: 25_000 });

  // колокольчик: сводка и напоминание, прочитанное гасит счётчик
  const bell = page.getByRole('button', { name: /^Уведомления/ }).first();
  await expect(bell).toContainText(/\d/);
  await bell.click();
  const panel = page.locator('[data-popsheet]');
  await expect(panel).toContainText(/Сегодня \d+ (дело|дела|дел)|На сегодня дел нет/);
  await expect(panel).toContainText(name);
  // Esc закрывает список, фокус возвращается на колокольчик
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();
  await bell.click();
  await panel.getByRole('button', { name: 'Прочитать всё' }).click();
  // на телефоне список это окно: колокольчик под ним скрыт, сначала закрываем
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(bell).not.toContainText(/\d/);

  // отметки хранятся на сервере: после перезагрузки (и на другом устройстве) прочитанное не всплывает снова
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(page.locator('div[data-leaving]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Уведомления/ }).first()).not.toContainText(/\d/);

  // название вместо Tamam CRM
  await expect(page.locator('aside').first()).toContainText('Моя студия');
  await expect(page).toHaveTitle('Моя студия');
  expect(errors).toEqual([]);

  // вернуть как было для остальных сценариев
  await page.request.patch('/api/me/settings', {
    data: { notify: false, brandName: 'Tamam CRM', assistantName: 'Ника', digestTime: '09:00' },
    headers: { ...json, Origin: new URL(page.url()).origin },
  });
});

test('всплывающих окон не больше двух, остальные тихо в колокольчике, «Показать все» открывает список', async ({
  page,
}, info) => {
  await login(page, { notify: true });
  const tag = `${info.project.name.startsWith('mobile') ? 'm' : 'd'}${Date.now().toString(36).slice(-4)}`;
  const headers = { ...json, Origin: new URL('http://localhost:8799').origin };
  await page.request.patch('/api/me/settings', {
    data: { notify: true, reminders: true, digestTime: '00:00' },
    headers,
  });
  const long = `Очень длинное название кофейни у самого вокзала в центре большого города ${tag}`;
  for (let i = 0; i < 5; i++) {
    const t = new Date(Date.now() + (3 + i) * 60_000);
    await createLead(page, {
      name: i === 0 ? long : `Лид ${i} ${tag}`,
      next: 'обсудить демо',
      nextDate: today(),
      nextTime: `${p2(t.getHours())}:${p2(t.getMinutes())}`,
      nextActionType: 'call',
    });
  }
  await page.goto('/app/');
  const toast = page.locator('div[data-leaving]');
  await expect(toast.first()).toBeVisible({ timeout: 10_000 });

  // в любой момент не больше двух
  let max = 0;
  for (let i = 0; i < 12; i++) {
    max = Math.max(max, await toast.count());
    await page.waitForTimeout(500);
  }
  expect(max).toBeLessThanOrEqual(2);

  // окна стоят под шапкой, не закрывая колокольчик
  const geo = await page.evaluate(() => {
    const t = document.querySelector('div[data-leaving]')?.getBoundingClientRect();
    const h = document.querySelector('header')?.getBoundingClientRect();
    return t && h ? { toastTop: t.top, headerBottom: h.bottom } : null;
  });
  expect(geo).not.toBeNull();
  expect(geo!.toastTop).toBeGreaterThanOrEqual(geo!.headerBottom);

  // длинное имя в одну строку, обрезается многоточием
  const titles = page.locator('[class*="Notifications__title"]');
  const cut = await titles.evaluateAll((els) =>
    els.some(
      (e) =>
        getComputedStyle(e).textOverflow === 'ellipsis' &&
        getComputedStyle(e).whiteSpace === 'nowrap',
    ),
  );
  expect(cut).toBe(true);

  // «Показать все» открывает список, где есть и тихо отложенные
  await page.getByRole('button', { name: /^Показать все/ }).click();
  const panel = page.locator('[data-popsheet]');
  await expect(panel).toBeVisible();
  await expect(toast).toHaveCount(0, { timeout: 3000 });
  const items = await panel.getByRole('button').filter({ hasText: 'Созвон в' }).count();
  expect(items).toBeGreaterThanOrEqual(5);
  await page.keyboard.press('Escape');
  await page.request.patch('/api/me/settings', { data: { notify: false }, headers });
});
