import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { login, ORIGIN, today, watchConsole } from './helpers';

const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };
const name = (base: string) => `${base} ${test.info().project.name}`;
const isPhone = () => test.info().project.name === 'mobile-390';
const panel = (page: Page, title: string) => page.getByRole('dialog', { name: title, exact: true });

async function createProject(page: Page, title: string): Promise<string> {
  const res = await page.request.post('/api/v2/projects', {
    data: { name: title, client: 'Азиз', template: 'site', total: 40_000 },
    headers,
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { project: { id: string } }).project.id;
}
const noSideScroll = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  await login(page);
});

test('доступ: добавить, скопировать и показать пароль, просмотр в истории', async ({ page }) => {
  const errors = watchConsole(page);
  const title = name('Пекарня');
  await page.goto(`/app/projects?project=${await createProject(page, title)}`);
  const open = panel(page, title);
  await open.getByRole('tab', { name: 'Доступы' }).click();
  await open.getByRole('button', { name: 'Доступ', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Новый доступ' });
  await form.getByRole('button', { name: 'Добавить' }).click();
  await expect(form.getByText('Укажите название')).toBeVisible();
  await form.getByLabel('Название').fill('Хостинг');
  await form.getByLabel('Адрес входа').fill('panel.example.com');
  await form.getByLabel('Логин').fill('admin');
  await form.getByLabel('Пароль').fill('Test-Pass 1');
  await form.getByRole('button', { name: 'Добавить' }).click();

  const card = open.getByRole('region', { name: 'Хостинг' });
  await expect(card.getByRole('link')).toHaveAttribute('href', 'https://panel.example.com/');
  await expect(card.getByText('Test-Pass 1')).toHaveCount(0);
  await card.getByRole('button', { name: 'Скопировать пароль' }).click();
  await expect(page.getByText('Пароль скопирован')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Test-Pass 1');
  await card.getByRole('button', { name: 'Показать пароль' }).click();
  await expect(card.getByText('Test-Pass 1')).toBeVisible();
  await noSideScroll(page);
  await card.getByRole('button', { name: 'Спрятать пароль' }).click();
  await expect(card.getByText('Test-Pass 1')).toHaveCount(0);

  await open.getByRole('tab', { name: 'Дорога' }).click();
  await open.getByRole('button', { name: 'История проекта' }).click();
  await expect(open.getByText('Пароль просмотрен: Хостинг')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('продление: видно в «Сегодня», «Продлил» двигает срок, «Вернуть» отменяет', async ({
  page,
}) => {
  const title = name('Клиника');
  const what = name('Домен');
  const id = await createProject(page, title);
  await page.goto(`/app/projects?project=${id}&tab=renewals`);
  const open = panel(page, title);
  await open.getByRole('button', { name: 'Продление', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Новое продление' });
  await form.getByLabel('Что продлеваем').fill(what);
  await form.getByLabel('Оплачено до').fill(today(3));
  await form.getByLabel('Сумма, рублей').fill('1500');
  await form.getByRole('button', { name: 'Добавить' }).click();
  await expect(open.getByText('через 3 дня')).toBeVisible();
  await expect(open.getByRole('tab', { name: /Продления/ }).getByRole('img')).toBeVisible();

  await page.goto('/app/');
  const group = page.getByRole('region', { name: 'Продлить' });
  await group.getByRole('button', { name: new RegExp(`^${what}.*${title}`) }).click();
  await expect(open.getByRole('tab', { name: /Продления/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await open.getByRole('button', { name: 'Закрыть проект' }).click();
  await group.getByRole('button', { name: `Продлил: ${what}` }).click();
  await expect(group.getByText(what)).toHaveCount(0);
  await page.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await expect(group.getByText(what)).toBeVisible();
  await noSideScroll(page);
});

test('общий список продлений: своя подписка без проекта', async ({ page }) => {
  await page.goto('/app/projects?view=renewals');
  const what = name('Подписка');
  await page.getByRole('button', { name: 'Новое продление' }).click();
  const form = page.getByRole('dialog', { name: 'Новое продление' });
  await form.getByLabel('Что продлеваем').fill(what);
  await form.getByLabel('Оплачено до').fill(today(20));
  await form.getByRole('button', { name: 'Раз в месяц' }).click();
  await form.getByRole('button', { name: 'Добавить' }).click();
  const group = page.getByRole('region', { name: 'В течение месяца' });
  const row = group.getByRole('button', { name: new RegExp(`^${what}.*Моя подписка`) });
  await expect(row).toBeVisible();
  await noSideScroll(page);
  // продление уезжает в другую группу, а «Вернуть» всё равно есть
  await group.getByRole('button', { name: `Продлил: ${what}` }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await expect(row).toBeVisible();
  if (isPhone()) {
    await page.setViewportSize({ width: 320, height: 640 });
    await noSideScroll(page);
    await expect(page.getByRole('button', { name: 'Новое продление' })).toBeInViewport({
      ratio: 1,
    });
  }
  await row.click();
  const edit = page.getByRole('dialog', { name: 'Продление' });
  await edit.getByRole('button', { name: 'Удалить' }).click();
  await edit.getByRole('button', { name: 'Точно удалить?' }).click();
  await expect(row).toHaveCount(0);
});

test('файл: загрузить частями, скачать тот же, ссылка на Диск рядом', async ({ page }) => {
  const errors = watchConsole(page);
  const title = name('Школа танцев');
  await page.goto(`/app/projects?project=${await createProject(page, title)}&tab=files`);
  const open = panel(page, title);
  // две полные части и хвост, внутри все возможные байты
  const bytes = Buffer.from(Uint8Array.from({ length: 1_600_001 }, (_, i) => (i * 7) % 256));
  await open.getByLabel('Выбрать файлы').setInputFiles([
    { name: 'Договор.pdf', mimeType: 'application/pdf', buffer: bytes },
    { name: 'Пусто.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) },
  ]);
  await expect(page.getByText('Пусто.txt: Файл пустой.')).toBeVisible();
  const file = open.getByRole('button', { name: 'Скачать: Договор.pdf' });
  await expect(file).toContainText('1,6 МБ');
  const [got] = await Promise.all([page.waitForEvent('download'), file.click()]);
  expect(got.suggestedFilename()).toBe('Договор.pdf');
  expect(readFileSync(await got.path()).equals(bytes)).toBe(true);

  await open.getByRole('button', { name: 'Ссылка', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Ссылка на файл' });
  await form.getByLabel(/^Ссылка/).fill('drive.google.com/drive/folders/abc');
  await form.getByLabel('Название').fill('Папка проекта');
  await form.getByRole('button', { name: 'Добавить' }).click();
  const link = open.getByRole('link', { name: /Папка проекта/ });
  await expect(link).toContainText('Google Диск');
  await expect(link).toHaveAttribute('href', 'https://drive.google.com/drive/folders/abc');
  if (isPhone()) await noSideScroll(page);
  expect(errors).toEqual([]);
});
