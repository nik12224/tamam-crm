import { expect, test } from '@playwright/test';
import { createLead, getLead, login } from './helpers';

const MAIN = '79001112233';
const DIRECTOR_TAIL = '790044455';
const MOBILE_HEADER_COMPACT_PX = 90;

test.beforeEach(async ({ page }) => {
  await login(page);
});

test('директор становится основным номером, прежний остаётся в списке', async ({ page }, info) => {
  // база общая у двух проектов: номер директора свой на каждый, иначе сработает защита от дубликатов
  const suffix = info.project.name.startsWith('mobile') ? '77' : '88';
  const DIRECTOR = `${DIRECTOR_TAIL}${suffix}`;
  const id = await createLead(page, {
    name: `Тест Директор ${info.project.name}`,
    phone: '+7 900 111-22-33 звонить после 18:00',
  });
  await page.goto(`/app/leads?lead=${id}`);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('tab', { name: 'О клиенте' }).click();
  await dialog.getByRole('button', { name: /Ещё номер/ }).click();
  await dialog.getByLabel('Чей номер').fill('Директор');
  await dialog.getByRole('textbox', { name: 'Дополнительный номер' }).fill(DIRECTOR.slice(1));
  await dialog.getByRole('button', { name: 'Добавить номер' }).click();
  await dialog
    .getByRole('listitem')
    .filter({ hasText: 'Директор' })
    .getByRole('button', { name: 'Основной' })
    .click();
  await expect.poll(async () => (await getLead(page, id)).phones.main).toBe(DIRECTOR);
  const lead = await getLead(page, id);
  expect(lead.phone).toContain('звонить после 18:00');
  expect(JSON.stringify(lead.extra.contacts)).toContain(MAIN);
});

test('«Изменить лида» меняет название, номер остаётся', async ({ page }, info) => {
  // в имени цифр быть не может, поэтому метка проекта словом
  const tag = info.project.name.startsWith('mobile') ? 'телефон' : 'компьютер';
  const id = await createLead(page, {
    name: `Тест Правка ${tag}`,
    phone: '+7 900 111-22-33',
  });
  await page.goto(`/app/leads?lead=${id}`);
  await page.getByRole('button', { name: 'Изменить лида' }).click();
  const form = page.getByRole('dialog', { name: 'Изменить лида' });
  await form.locator('input').first().fill(`Тест Правка Новое ${tag}`);
  await form.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(async () => (await getLead(page, id)).name).toBe(`Тест Правка Новое ${tag}`);
  expect((await getLead(page, id)).phones.main).toBe(MAIN);
});

test.describe('телефон', () => {
  test.skip(({ isMobile }) => !isMobile, 'только для мобильного проекта');

  test('шапка при прокрутке липнет и сжимается, наверху разворачивается', async ({ page }) => {
    for (let i = 0; i < 14; i++) await createLead(page, { name: `Тест Лента ${i}` });
    await page.goto('/app/leads');
    // ждём, пока лента догрузится: иначе крутить ещё нечего и шапка не сожмётся
    await expect(page.getByText('Тест Лента 13').first()).toBeVisible();
    const header = page.locator('header').first();
    const full = (await header.boundingBox())?.height ?? 0;
    await page.mouse.wheel(0, 700);
    await expect
      .poll(async () => (await header.boundingBox())?.height ?? 999)
      .toBeLessThan(MOBILE_HEADER_COMPACT_PX);
    expect((await header.boundingBox())?.y ?? 999).toBeLessThan(MOBILE_HEADER_COMPACT_PX);
    await page.mouse.wheel(0, -2000);
    await expect
      .poll(async () => (await header.boundingBox())?.height ?? 0)
      .toBeGreaterThan(full - 4);
  });

  test('фильтры стадий в одну ленту, а не в несколько строк', async ({ page }) => {
    await page.goto('/app/leads');
    await expect(page.getByRole('button', { name: /Активные/ })).toBeVisible();
    const pills = page.locator('button[aria-pressed]').filter({ hasText: /Активные|Новый|Отказ/ });
    const tops = await pills.evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().top)),
    );
    expect(new Set(tops).size).toBe(1);
  });
});

test('старая ссылка «Жду ответа» ведёт в «Все лиды» с фильтром', async ({ page }) => {
  await page.goto('/app/waiting');
  await expect(page).toHaveURL(/\/app\/leads\?owner=client/);
  await expect(
    page.getByRole('group', { name: 'Чей ход' }).getByRole('button', { name: 'Жду ответа' }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test.describe('телефон: «Готово» закреплено внизу карточки', () => {
  test.skip(({ isMobile }) => !isMobile, 'только для мобильного проекта');

  test('кнопка видна после прокрутки истории и открывает лист', async ({ page }) => {
    const id = await createLead(page, {
      name: 'Тест Закреп',
      phone: '+7 900 111-22-33',
      next: 'Написать',
      nextDate: '2026-12-14',
      nextActionOwner: 'me',
      nextActionType: 'message',
    });
    await page.goto(`/app/leads?lead=${id}`);
    const dialog = page.getByRole('dialog');
    await dialog.locator('[class*=LeadPanel__scroll]').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const done = dialog.getByRole('button', { name: 'Готово' }).last();
    await expect(done).toBeInViewport();
    await done.click();
    await expect(page.getByPlaceholder('Итог: что получилось')).toBeVisible();
  });
});
