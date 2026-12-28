import { expect, test, type Page } from '@playwright/test';
import { login, ORIGIN, watchConsole } from './helpers';

const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };

/** Проект с заметкой, карточка открыта. */
async function openProject(page: Page, base: string, note: string) {
  const title = `${base} ${test.info().project.name}`;
  const res = await page.request.post('/api/v2/projects', {
    data: { name: title, template: 'bot', note },
    headers,
  });
  expect(res.status()).toBe(201);
  const { id } = ((await res.json()) as { project: { id: string } }).project;
  await page.goto(`/app/projects?project=${id}`);
  const card = page.getByRole('dialog', { name: title });
  const field = card.getByLabel('Текст заметки');
  return {
    id,
    card,
    field,
    block: card.getByRole('region', { name: 'Заметка' }),
    save: card.getByRole('button', { name: 'Сохранить', exact: true }),
    ask: page.getByRole('dialog', { name: 'Сохранить изменения?' }),
    patch: (body: object) => page.request.patch(`/api/v2/projects/${id}`, { data: body, headers }),
    saved: async () => {
      const all = (await (await page.request.get('/api/v2/projects')).json()) as {
        items: { id: string; note: string }[];
      };
      return all.items.find((p) => p.id === id)?.note;
    },
  };
}

test.beforeEach(async ({ page }) => {
  await login(page);
});

test('пустая заметка видна, правится на месте, поле растёт, Esc не закрывает карточку', async ({
  page,
}) => {
  const errors = watchConsole(page);
  const p = await openProject(page, 'Заметка', '');
  await p.block.getByRole('button', { name: /^Добавить заметку/ }).click();
  await expect(p.field).toBeFocused();
  const before = (await p.field.boundingBox())!.height;
  const long = Array.from({ length: 12 }, (_, i) => `Решение ${i + 1}`).join('\n');
  await p.field.fill(`${long}\nhttps://example.com/menu`);
  expect((await p.field.boundingBox())!.height).toBeGreaterThan(before + 100);
  await p.block.screenshot({ path: test.info().outputPath('edit.png') });
  await p.save.click();
  await expect(p.field).toHaveCount(0);
  await expect(p.block).toContainText('Решение 12');
  expect(await p.saved()).toContain('Решение 12\nhttps://example.com/menu');

  // ссылка открывается и правку не включает
  const [tab] = await Promise.all([
    page.waitForEvent('popup'),
    p.block.getByRole('link', { name: 'https://example.com/menu' }).click(),
  ]);
  await tab.close();
  await expect(p.field).toHaveCount(0);

  // нажатие на сам текст, курсор в конце, Esc бросает правку, карточка остаётся
  await p.block
    .getByText('Решение 1', { exact: false })
    .last()
    .click({ position: { x: 20, y: 14 } });
  await page.keyboard.type(' лишнее');
  await expect(p.field).toHaveValue(/menu лишнее$/);
  await page.keyboard.press('Escape');
  await expect(p.field).toHaveCount(0);
  await expect(p.card).toBeVisible();
  await expect(p.block).not.toContainText('лишнее');

  await p.block.getByRole('button', { name: 'Изменить заметку' }).click();
  await p.field.fill('Коротко');
  await page.keyboard.press('Control+Enter');
  await expect(p.block).toContainText('Коротко');
  await p.block.getByRole('button', { name: 'Изменить заметку' }).click();
  await p.field.fill('я'.repeat(4990));
  await expect(p.block.getByText('Осталось 10')).toBeVisible();
  expect(errors).toEqual([]);
});

test('уход с несохранённым текстом: CRM спрашивает и потом идёт дальше', async ({ page }) => {
  const errors = watchConsole(page);
  const p = await openProject(page, 'Уход', 'Начало');
  const edit = p.block.getByRole('button', { name: 'Изменить заметку' });

  // без правок уходит молча
  await edit.click();
  await p.card.getByRole('tab', { name: 'Файлы' }).click();
  await expect(p.card.getByRole('tab', { name: 'Файлы' })).toHaveAttribute('aria-selected', 'true');
  await p.card.getByRole('tab', { name: 'Дорога' }).click();

  // вкладка: вернуться, потом сохранить и перейти
  await edit.click();
  await p.field.fill('Начало и ответ');
  await p.card.getByRole('tab', { name: 'Доступы' }).click();
  await p.ask.getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(p.field).toHaveValue('Начало и ответ');
  await p.card.getByRole('tab', { name: 'Доступы' }).click();
  await p.ask.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(p.card.getByRole('tab', { name: 'Доступы' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await p.saved()).toBe('Начало и ответ');
  await p.card.getByRole('tab', { name: 'Дорога' }).click();

  // мимо поля: спрашивает, а сама кнопка не срабатывает
  await edit.click();
  await p.field.fill('Черновик');
  await p.card.getByRole('button', { name: 'Этап готов' }).click();
  await expect(p.ask).toBeVisible();
  // робот жмёт Esc раньше, чем окно начинает его слушать: человек так не успеет, поэтому повторяем
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(p.ask).toHaveCount(0, { timeout: 500 });
  }).toPass();
  await expect(p.card).toBeVisible();
  await expect(p.field).toHaveValue('Черновик');

  // крестик карточки: не сохранять
  await p.card.getByRole('button', { name: 'Закрыть проект' }).click();
  await p.ask.getByRole('button', { name: 'Не сохранять' }).click();
  await expect(p.card).toHaveCount(0);
  expect(await p.saved()).toBe('Начало и ответ');
  expect(errors).toEqual([]);
});

test('нет связи и чужая правка: текст не теряется и не затирает молча', async ({ page }) => {
  const p = await openProject(page, 'Спор', 'Начало');
  const url = `**/api/v2/projects/${p.id}`;
  const edit = p.block.getByRole('button', { name: 'Изменить заметку' });
  await edit.click();
  await p.field.fill('Моё');
  await page.route(url, (r) => r.abort());
  await p.save.click();
  await expect(p.block.getByRole('alert')).toContainText('Нет связи');
  await expect(p.field).toHaveValue('Моё');
  await page.unroute(url);

  expect((await p.patch({ note: 'Начало\nот нейросети' })).ok()).toBe(true);
  await p.block.getByRole('button', { name: 'Повторить' }).click();
  await expect(p.block.getByRole('alert')).toContainText('от нейросети');
  await expect(p.field).toHaveValue('Моё');
  await p.block.screenshot({ path: test.info().outputPath('conflict.png') });
  await p.block.getByRole('button', { name: 'Сохранить моё' }).click();
  await expect(p.field).toHaveCount(0);
  expect(await p.saved()).toBe('Моё');

  await edit.click();
  await p.field.fill('Опять моё');
  await p.patch({ note: 'Чужое' });
  await p.save.click();
  await p.block.getByRole('button', { name: 'Оставить то, что в CRM' }).click();
  await expect(p.block).toContainText('Чужое');
  // правка со стороны приходит сама, без перезагрузки
  await p.patch({ note: 'Свежее' });
  await expect(p.block).toContainText('Свежее', { timeout: 10_000 });
});
