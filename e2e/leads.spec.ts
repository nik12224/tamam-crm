import { expect, test, type Page } from '@playwright/test';
import { createLead, getLead, history, login, patchLead, today, watchConsole } from './helpers';

const open = async (page: Page, id: string) => {
  await page.goto(`/app/leads?lead=${id}`);
  await expect(page.getByRole('dialog')).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await login(page);
});

test('новый лид через форму: два телефона, WhatsApp берётся из своего поля', async ({
  page,
}, info) => {
  const errors = watchConsole(page);
  await page.goto('/app/');
  await page.getByRole('button', { name: 'Новый лид' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('Например, Кофейня «Зерно»').fill('Тест Два телефона');
  await dialog.getByRole('textbox', { name: 'Телефон', exact: true }).fill('9001112233');
  await dialog.getByLabel('WhatsApp на этом же номере').uncheck();
  await dialog.getByRole('textbox', { name: 'Номер WhatsApp' }).fill('9004445566');
  await dialog.getByRole('button', { name: /^Создать/ }).click();
  await expect(page).toHaveURL(/lead=/);
  const wa = page.getByRole('link', { name: 'Открыть WhatsApp' }).first();
  // на телефоне wa.me, на компьютере по умолчанию веб-версия с открытым чатом (новая вкладка)
  await expect(wa).toHaveAttribute(
    'href',
    info.project.name.startsWith('mobile')
      ? /wa\.me\/79004445566/
      : /web\.whatsapp\.com\/send\?phone=79004445566/,
  );
  expect(errors).toEqual([]);
});

test('ссылки лида показываются чипами с подписью, опасные не открываются', async ({ page }) => {
  const id = await createLead(page, { name: 'Тест Ссылки' });
  await patchLead(page, id, {
    links: [
      'https://2gis.ru/derbent/x',
      'https://instagram.com/test_user',
      'https://t.me/test_user',
    ],
  });
  await open(page, id);
  await page.getByRole('tab', { name: 'О клиенте' }).click();
  await page.getByText('Ссылки', { exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('2ГИС')).toBeVisible();
  await expect(dialog.getByText('Instagram @test_user')).toBeVisible();
  await expect(dialog.getByText('Telegram @test_user')).toBeVisible();
  const bad = await page.request.patch(`/api/v2/leads/${id}`, {
    data: { links: ['javascript:alert(1)'] },
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8799' },
  });
  expect(bad.status()).toBe(422);
});

test('«Готово» пишет итог в историю и задаёт следующий шаг', async ({ page, isMobile }) => {
  const id = await createLead(page, {
    name: 'Тест Готово',
    stage: 'new',
    nextDate: today(),
    nextActionType: 'message',
    next: 'Написать',
  });
  await open(page, id);
  await page
    .getByRole('button', { name: /Готово/ })
    .first()
    .click();
  // два подписанных блока: что уже случилось и что будет дальше
  await expect(page.getByText('1. Что произошло')).toBeVisible();
  await expect(page.getByText('2. Что дальше')).toBeVisible();
  // на телефоне итог выбирают лентой, поле для своего текста открывается отдельно
  if (isMobile) await page.getByRole('button', { name: 'Свой текст' }).click();
  await page.getByLabel('Итог шага').fill('Отправил первое сообщение');
  await page.getByRole('button', { name: 'Сохранить шаг' }).click();
  await expect
    .poll(async () => (await history(page, id)).join(' | '))
    .toContain('Отправил первое сообщение');
});

test('поиск находит по имени и по цифрам телефона в любом формате', async ({ page }) => {
  await createLead(page, { name: 'Тест Поиск Альфа', phone: '+7 900 777-88-99' });
  await createLead(page, { name: 'Тест Поиск Бета', phone: '+7 900 111-00-11' });
  await page.goto('/app/leads?q=Альфа');
  await expect(page.getByText('Тест Поиск Альфа').first()).toBeVisible();
  await expect(page.getByText('Тест Поиск Бета')).toHaveCount(0);
  await page.goto('/app/leads?q=7778899');
  await expect(page.getByText('Тест Поиск Альфа').first()).toBeVisible();
  await expect(page.getByText('Тест Поиск Бета')).toHaveCount(0);
});

test('массовые действия: смена стадии пишется в историю, удаление просит подтверждение', async ({
  page,
}, info) => {
  // база общая для обоих экранов: имена с меткой проекта не пересекаются
  const tag = info.project.name;
  const a = await createLead(page, { name: `Тест Масса А ${tag}`, stage: 'new' });
  const b = await createLead(page, { name: `Тест Масса Б ${tag}`, stage: 'new' });
  await page.goto('/app/leads');
  await page.getByRole('checkbox', { name: `Выбрать: Тест Масса А ${tag}` }).check();
  await page.getByRole('checkbox', { name: `Выбрать: Тест Масса Б ${tag}` }).check();
  const bar = page.getByRole('region', { name: 'Действия с выбранными' });
  await expect(bar).toContainText('Выбрано 2');
  await bar.getByRole('button', { name: 'Стадия' }).click();
  await page
    .locator('[data-popsheet]')
    .getByRole('button', { name: 'Связались', exact: true })
    .click();
  await expect.poll(async () => (await getLead(page, a)).stage).toBe('wrote');
  expect((await getLead(page, b)).stage).toBe('wrote');
  expect((await history(page, a)).length).toBeGreaterThan(1);

  await page.getByRole('checkbox', { name: `Выбрать: Тест Масса А ${tag}` }).check();
  await bar.getByRole('button', { name: 'Удалить' }).click();
  await expect(page.getByRole('dialog')).toContainText('Удалить лидов: 1');
  await page.getByRole('dialog').getByRole('button', { name: 'Отмена' }).click();
  expect((await getLead(page, a)).id).toBe(a);
  await bar.getByRole('button', { name: 'Удалить' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click();
  await expect.poll(async () => (await page.request.get(`/api/v2/leads/${a}`)).status()).toBe(404);
});

test('«Сегодня» умеет выбирать и показывает нижнюю панель', async ({ page }) => {
  await createLead(page, {
    name: 'Тест Сегодня',
    stage: 'new',
    nextDate: today(-1),
    nextActionType: 'message',
    next: 'Написать',
  });
  await createLead(page, {
    name: 'Тест Жду',
    stage: 'wrote',
    nextActionOwner: 'client',
    nextActionType: 'message',
  });
  for (const route of ['/app/']) {
    await page.goto(route);
    await page.getByRole('button', { name: 'Выбрать', exact: true }).click();
    await page
      .getByRole('checkbox', { name: /^Выбрать: Тест/ })
      .first()
      .check();
    await expect(page.getByRole('region', { name: 'Действия с выбранными' })).toBeVisible();
  }
});

test('тот же номер в другом написании: предупреждение, можно создать всё равно', async ({
  page,
}, info) => {
  // база общая у двух проектов: номер свой на каждый, чтобы не пересечься
  const tail = info.project.name.startsWith('mobile') ? '2' : '1';
  const errors = watchConsole(page);
  await page.goto('/app/');
  const create = async (name: string, phone: string) => {
    await page.getByRole('button', { name: 'Новый лид' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByPlaceholder('Например, Кофейня «Зерно»').fill(name);
    await dialog.getByRole('textbox', { name: 'Телефон', exact: true }).fill(phone);
    return dialog;
  };
  const first = await create('Дубль Первый', `900555010${tail}`);
  await first.getByRole('button', { name: /^Создать/ }).click();
  await expect(page).toHaveURL(/lead=/);
  await page.goto('/app/');

  const second = await create('Дубль Второй', `8900555010${tail}`);
  await expect(second.getByRole('alert')).toContainText('Дубль Первый');
  await second.getByRole('button', { name: 'Создать всё равно' }).click();
  await expect(page).toHaveURL(/lead=/);
  expect(errors).toEqual([]);
});
