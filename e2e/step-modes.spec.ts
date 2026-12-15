import { expect, test } from '@playwright/test';
import { createLead, getLead, login, today } from './helpers';

test.beforeEach(async ({ page }) => {
  await login(page);
});

test('шаг в двух режимах: «Жду ответа» без выбора типа, «Мне нужно» с типом', async ({
  page,
}, info) => {
  const tag = info.project.name.startsWith('mobile') ? 'телефон' : 'компьютер';
  const id = await createLead(page, {
    name: `Тест Шаг ${tag}`,
    stage: 'new',
    nextDate: today(),
    nextActionType: 'message',
    next: 'Написать',
  });
  await page.goto(`/app/leads?lead=${id}`);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Изменить', exact: true }).click();

  // режим «Мне нужно»: есть типы действий
  await expect(dialog.getByRole('group', { name: 'Тип действия' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Жду ответа' }).click();

  // режим «Жду ответа»: типов нет, есть причины и напоминание без «Сегодня»
  await expect(dialog.getByRole('group', { name: 'Тип действия' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Сегодня', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'ответ на демо' }).click();
  await dialog.getByRole('button', { name: 'Сохранить шаг' }).click();

  await expect.poll(async () => (await getLead(page, id)).nextActionOwner).toBe('client');
  const lead = await getLead(page, id);
  expect(lead.nextActionType).toBe('followup');
  expect(lead.next).toBe('ответ на демо');
  await expect(dialog.getByText('Жду: ответ на демо')).toBeVisible();
});
