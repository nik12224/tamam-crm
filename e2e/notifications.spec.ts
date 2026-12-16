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
  await expect(toast).toContainText(assistant);
  await expect(toast).toContainText('Тест Напоминание', { timeout: 8000 });
  // уведомления идут по одному: закрываем, пока не кончатся
  await expect(async () => {
    if (await toast.count()) await toast.getByRole('button', { name: 'Закрыть' }).click();
    await expect(toast).toHaveCount(0, { timeout: 1500 });
  }).toPass({ timeout: 25_000 });

  // колокольчик: сводка и напоминание, прочитанное гасит счётчик
  const bell = page.getByRole('button', { name: /^Уведомления/ }).first();
  await expect(bell).toContainText(/\d/);
  await bell.click();
  const panel = page.locator('[class*="Notifications__panel"]');
  await expect(panel).toContainText(/Сегодня \d+ (дело|дела|дел)|На сегодня дел нет/);
  await expect(panel).toContainText(name);
  await panel.getByRole('button', { name: 'Прочитать всё' }).click();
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
