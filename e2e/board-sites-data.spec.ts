import { expect, test } from '@playwright/test';
import { createLead, getLead, login, watchConsole } from './helpers';

const DND_CLICK_GUARD_MS = 150;

test.beforeEach(async ({ page }) => {
  await login(page);
});

test('воронка: перетаскивание карточки меняет стадию, режим по срокам не роняет страницу', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('mobile'), 'перетаскивание мышью проверяем на десктопе');
  const errors = watchConsole(page);
  const id = await createLead(page, { name: 'Тест Доска', stage: 'new' });
  await page.goto('/app/board');
  const card = page.getByRole('group', { name: 'Тест Доска' });
  const target = page.getByRole('region', { name: /^Связались/ });
  const from = await card.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('нет карточки или колонки');
  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 40, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + 120, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await getLead(page, id)).stage).toBe('wrote');
  // dnd-kit 50 мс после броска гасит любые клики: человек так быстро не кликает, тест ждёт
  await page.waitForTimeout(DND_CLICK_GUARD_MS);
  await page.getByRole('button', { name: 'По срокам' }).click();
  await expect(
    page.getByRole('region', { name: /^Просрочено|^Сегодня|^Без шага/ }).first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('сайты: добавить, найти, удалить с подтверждением; javascript: не принимается', async ({
  page,
}) => {
  await page.goto('/app/sites');
  await page
    .getByRole('button', { name: /Добавить/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder(/Демо для кофейни/).fill('Тест Сайт Демо');
  await dialog.getByPlaceholder('https://').fill('javascript:alert(1)');
  await dialog.getByRole('button', { name: 'Добавить' }).click();
  await expect(dialog.getByText('Нужна ссылка вида https://example.com')).toBeVisible();
  await dialog.getByPlaceholder('https://').fill('demo.example.com');
  await dialog.getByRole('button', { name: 'Добавить' }).click();
  const link = page.getByRole('link', { name: /demo\.example\.com/ });
  await expect(link).toHaveAttribute('href', 'https://demo.example.com/');
  await expect(link).toHaveAttribute('rel', /noopener/);
  await page.getByRole('button', { name: 'Удалить: Тест Сайт Демо' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click();
  await expect(page.getByText('Тест Сайт Демо')).toHaveCount(0);
});

test('экспорт: файл в формате старой CRM с лидами, историей и сайтами; импорт возвращает данные', async ({
  page,
}, info) => {
  // номер свой на каждый проект: база общая, а лид с чужим номером при импорте пропускается
  const last = info.project.name.startsWith('mobile') ? '11' : '22';
  const id = await createLead(page, {
    name: 'Тест Экспорт',
    phone: `+7 900 123-45-${last} (WA +7 900 765-43-${last})`,
    city: 'Дербент',
  });
  await page.goto('/app/data');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Скачать файл' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^tamam-crm-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();
  const { readFileSync } = await import('node:fs');
  const data = JSON.parse(readFileSync(path, 'utf8')) as {
    v: number;
    leads: { id: string; data: { name: string; history: unknown[] } }[];
    sites: unknown[];
  };
  expect(data.v).toBe(1);
  expect(Array.isArray(data.sites)).toBe(true);
  const mine = data.leads.find((l) => l.id === id);
  expect(mine?.data.name).toBe('Тест Экспорт');
  expect(Array.isArray(mine?.data.history)).toBe(true);

  // импорт: тот же файл целиком возвращается без потерь, по id записи обновляются
  await page.locator('textarea').fill(JSON.stringify(data));
  await page.getByRole('button', { name: 'Импортировать' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Импортировать' }).click();
  await expect(page.getByText(/Готово: загружено \d+/)).toBeVisible();
  expect((await getLead(page, id)).name).toBe('Тест Экспорт');
});
