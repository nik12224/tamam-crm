import { expect, test } from '@playwright/test';
import { login } from './helpers';

/** Настоящий Telegram в проверках не нужен: ответы сервера подменяем, смотрим экран. */
test('настройки: подключить Telegram, открыть бота, отключить', async ({ page }) => {
  await login(page);
  let link: object | null = null;
  await page.route('**/api/v2/telegram', async (route) => {
    if (route.request().method() === 'DELETE') link = null;
    await route.fulfill({ json: { ready: true, link } });
  });
  await page.route('**/api/v2/telegram/link', (route) =>
    route.fulfill({ json: { url: 'https://t.me/tamam_test_bot?start=abc' } }),
  );
  await page.goto('/app/settings');
  const card = page.getByRole('region', { name: 'Бот в Telegram' });
  await card.getByRole('button', { name: 'Подключить Telegram' }).click();
  await expect(card.getByRole('link', { name: 'Открыть бота' })).toHaveAttribute(
    'href',
    'https://t.me/tamam_test_bot?start=abc',
  );
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: test.info().outputPath('link.png') });

  // человек нажал «Да» в боте: карточка сама узнаёт об этом
  link = { name: 'Тест', username: 'test', created: 1, blocked: true };
  await expect(card.getByText('Подключён: Тест (@test)')).toBeVisible();
  await expect(card.getByText('Бот остановлен в Telegram')).toBeVisible();
  // выключили утреннюю сводку: выбор сохранился на сервере
  const digest = card.getByRole('checkbox', { name: 'Утренняя сводка' });
  const was = await digest.isChecked();
  await digest.click();
  await expect
    .poll(async () => {
      const res = await page.request.get('/api/me/settings');
      return ((await res.json()) as { settings: { tgDigest: boolean } }).settings.tgDigest;
    })
    .toBe(!was);
  await card.getByRole('button', { name: 'Отключить' }).click();
  await card.screenshot({ path: test.info().outputPath('linked.png') });
  await card.getByRole('button', { name: 'Да, отключить' }).click();
  await expect(card.getByRole('button', { name: 'Подключить Telegram' })).toBeVisible();
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(wide).toBe(false);
});

test('без ключа бота: вебхук закрыт, карточка объясняет, что сделать', async ({ page }) => {
  await login(page);
  const res = await page.request.post('/tg/webhook', { data: { update_id: 1 } });
  expect(res.status()).toBe(404);
  await page.route('**/api/me', async (route) => {
    const real = await route.fetch();
    const { user } = (await real.json()) as { user: object };
    // порядок сценариев бывает разный: тестовый человек не всегда первый в базе
    await route.fulfill({ json: { user: { ...user, owner: true } } });
  });
  await page.goto('/app/settings');
  await expect(page.getByText('TELEGRAM_BOT_TOKEN')).toBeVisible();
});
