import { expect, test, type Page } from '@playwright/test';
import { createLead, login, ORIGIN, watchConsole } from './helpers';

const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };
const name = (base: string) => `${base} ${test.info().project.name}`;

interface IMade {
  id: string;
  tasks: { id: string; title: string }[];
}
async function createProject(page: Page, over: object): Promise<IMade> {
  const res = await page.request.post('/api/v2/projects', {
    data: { client: 'Азиз', template: 'bot', total: 25_000, startAt: 1, ...over },
    headers,
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { project: IMade }).project;
}
const panel = (page: Page, title: string) => page.getByRole('dialog', { name: title });

test.beforeEach(async ({ page }) => {
  await login(page);
});

test('лид перешёл в «Ждём оплату»: CRM предлагает проект, название и сумма уже стоят', async ({
  page,
}) => {
  const errors = watchConsole(page);
  const lead = name('Кофейня Зерно');
  const id = await createLead(page, { name: lead, stage: 'offer', amount: '30к' });
  await page.goto(`/app/?lead=${id}`);
  const phone = test.info().project.name === 'mobile-390';
  if (phone) await page.getByRole('button', { name: /^Стадия:/ }).click();
  await page.getByRole('button', { name: 'Ждём оплату', exact: true }).click();

  const ask = page.getByRole('dialog', { name: 'Создать проект?' });
  await expect(ask.getByLabel('Название проекта')).toHaveValue(lead);
  await expect(ask.getByLabel('Сумма, рублей')).toHaveValue(/30\s000/);
  await ask.getByLabel('Как зовут клиента').fill('Али');
  await ask.getByRole('button', { name: 'Создать проект' }).click();

  const open = panel(page, lead);
  await expect(open.getByText('Предоплата, 2 из 10')).toBeVisible();
  await expect(open.getByText('Ждём от клиента: Али')).toBeVisible();
  // из проекта в карточку лида и обратно
  await open.getByRole('button', { name: 'Действия с проектом' }).click();
  await page.getByRole('button', { name: 'Карточка лида' }).click();
  await page.getByRole('button', { name: `Проект: ${lead}` }).click();
  await expect(panel(page, lead).getByText('Предоплата, 2 из 10')).toBeVisible();
  expect(errors).toEqual([]);
});

test('первая оплата: лид уходит из воронки в «Клиенты», снятая отметка возвращает', async ({
  page,
}) => {
  const errors = watchConsole(page);
  const title = name('Пекарня');
  const leadId = await createLead(page, { name: title, stage: 'paid' });
  const p = await createProject(page, { name: title, leadId });
  await page.goto('/app/board');
  await expect(page.getByText(title)).toBeVisible();

  await page.goto(`/app/projects?project=${p.id}`);
  const paid = panel(page, title).getByRole('checkbox', { name: 'Получено: Предоплата' }).first();
  await paid.click();
  await expect(page.getByText('лид теперь в «Клиентах»')).toBeVisible();

  await page.goto('/app/board');
  await expect(page.getByRole('heading', { name: 'Воронка' }).first()).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);

  await page.goto('/app/leads');
  await expect(page.getByRole('button', { name: /^Активные/ })).toBeVisible();
  await expect(page.getByRole('button', { name: title })).toHaveCount(0);
  await page.getByRole('button', { name: /^Клиенты/ }).click();
  const row = page.getByRole('row', { name: new RegExp(title) });
  await expect(row).toContainText('Клиент');
  // по имени находится и без фильтра
  await page.goto(`/app/leads?q=${encodeURIComponent(title)}`);
  await page.getByRole('button', { name: title }).click();
  const card = panel(page, title);
  await expect(card.getByText('Клиент', { exact: true })).toBeVisible();
  await expect(card.getByText('Первая оплата получена: теперь это клиент')).toBeVisible();

  const { items } = (await (await page.request.get('/api/v2/projects')).json()) as {
    items: { id: string; payments: { id: string; paidAt: number | null }[] }[];
  };
  const pay = items.find((x) => x.id === p.id)!.payments.find((x) => x.paidAt !== null)!;
  await page.request.patch(`/api/v2/payments/${pay.id}`, { data: { paid: false }, headers });
  await page.goto('/app/board');
  await expect(page.getByText(title)).toBeVisible();
  expect(errors).toEqual([]);
});

test('«Этап готов»: предупреждает о незакрытом, едет дальше, срок попадает в «Сегодня»', async ({
  page,
}) => {
  const title = name('Школа');
  const p = await createProject(page, { name: title });
  await page.goto(`/app/projects?project=${p.id}`);
  const open = panel(page, title);
  // деньги пришли: галочка в блоке «Ждём»
  await open.getByRole('checkbox', { name: 'Получено: Предоплата' }).first().click();
  await expect(open.getByText(/Получено 12\s500\s₽ из 25\s000/)).toBeVisible();

  await open.getByRole('button', { name: 'Этап готов' }).click();
  const warn = page.getByRole('dialog', { name: 'Закрыть этап?' });
  await expect(warn.getByRole('listitem')).toHaveCount(3);
  await warn.getByRole('button', { name: 'Всё равно дальше' }).click();
  const done = page.getByRole('dialog', { name: 'Этап готов' });
  await expect(done.getByText('ТЗ, 3 из 10')).toBeVisible();
  await expect(done.getByText('Отправить реквизиты')).toBeVisible();
  await done.getByRole('button', { name: 'Сегодня' }).click();
  await expect(done.getByRole('button', { name: 'Сегодня' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await done.getByRole('button', { name: 'Хорошо' }).click();
  await expect(open.getByText('мой ход, сегодня')).toBeVisible();

  await page.goto('/app/');
  const row = page
    .getByRole('region', { name: 'Задачи' })
    .getByRole('button', { name: new RegExp(`Отправить реквизиты.*${title}`) });
  await expect(row).toBeVisible();
  await row.click();
  await expect(panel(page, title)).toBeVisible();
});

test('задача без проекта: добавить, закрыть галочкой, вернуть', async ({ page }) => {
  await page.goto('/app/projects?view=tasks');
  const title = name('Продлить домен');
  await page.getByRole('button', { name: /^(Задача|Новая задача)$/ }).click();
  const form = page.getByRole('dialog', { name: 'Новая задача' });
  await form.getByLabel('Что сделать').fill(title);
  await form.getByRole('button', { name: 'Завтра' }).click();
  await form.getByRole('button', { name: 'Добавить' }).click();
  const box = page.getByRole('checkbox', { name: `Сделано: ${title}` });
  await expect(page.getByRole('region', { name: 'Потом' })).toContainText(title);
  await box.click();
  await expect(box).toHaveCount(0);
  await page.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await expect(box).toBeVisible();
});

test('этапы проекта: добавить, переставить, убрать, задачи не теряются', async ({ page }) => {
  const title = name('Лендинг');
  const p = await createProject(page, { name: title, template: 'custom', total: 0 });
  await page.request.post('/api/v2/tasks', {
    data: { title: 'Важное дело', projectId: p.id },
    headers,
  });
  await page.goto(`/app/projects?project=${p.id}`);
  const open = panel(page, title);
  await open.getByRole('button', { name: 'Действия с проектом' }).click();
  await page.getByRole('button', { name: 'Поменять этапы' }).click();
  const form = page.getByRole('dialog', { name: 'Этапы проекта' });
  await form.getByRole('button', { name: 'Убрать этап: Предоплата' }).click();
  await form.getByRole('button', { name: 'Этап', exact: true }).click();
  await form.getByLabel('Название этапа 5').fill('Реклама');
  await form.getByRole('button', { name: 'Выше: Реклама' }).click();
  await form.getByRole('button', { name: 'Сохранить' }).click();
  await expect(form).toHaveCount(0);
  await expect(open.getByText('Работа, 2 из 5')).toBeVisible();
  await expect(open.getByRole('button', { name: /^4\s*Реклама/ })).toBeVisible();
  await expect(open.getByText('Важное дело')).toBeVisible();
});
