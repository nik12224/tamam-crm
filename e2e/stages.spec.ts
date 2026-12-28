import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_FUNNEL } from '../src/server/domain/funnel';
import { addUser, createLead, getLead, history, ORIGIN, watchConsole } from './helpers';

/** Стадии меняем у отдельного человека: остальные сценарии ждут стандартную воронку. */
const TEMP = 'Temp-pass-1x';
const PASS = 'Brand-new-pass-7';
const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };
const loginOf = (project: string) => `stages-${project.replace(/\D/g, '')}`;

test.beforeEach(async ({ page }, info) => {
  const send = (path: string, data: object) => page.request.post(path, { data, headers });
  const login = loginOf(info.project.name);
  const enter = async (password: string) => (await send('/api/login', { login, password })).ok();
  if (!(await enter(PASS))) {
    addUser(login, TEMP);
    expect(await enter(TEMP)).toBeTruthy();
    expect((await send('/api/me/password', { current: TEMP, next: PASS })).ok()).toBeTruthy();
  }
  await page.addInitScript(() => localStorage.setItem('tamam-crm-seen-version', '999.0.0'));
  await page.request.patch('/api/me/settings', {
    data: { notify: false, profile: { onboarding: 'done', tour: true } },
    headers,
  });
  // начинаем со стандартных стадий и без лидов
  const { items, funnel } = (await (await page.request.get('/api/v2/leads')).json()) as {
    items: { id: string }[];
    funnel: { updated: number };
  };
  for (const { id } of items) await page.request.delete(`/api/v2/leads/${id}`, { headers });
  const reset = await page.request.put('/api/v2/stages', {
    data: { stages: DEFAULT_FUNNEL, was: funnel.updated },
    headers,
  });
  expect(reset.ok()).toBeTruthy();
});

const row = (page: Page, name: string) =>
  page.locator('[data-row]').filter({ has: page.getByRole('button', { name }) });
const names = (page: Page) => page.locator('[data-row] b').allTextContents();
const save = async (page: Page) => {
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByText('Изменений нет')).toBeVisible();
};

test('своя стадия: добавил, назвал, сохранил, и она везде', async ({ page }, info) => {
  const errors = watchConsole(page);
  const id = await createLead(page, { name: 'Кофейня Зерно', stage: 'new' });
  await page.goto('/app/board');
  await page.getByRole('link', { name: 'Настроить стадии' }).click();
  await expect(page.getByRole('heading', { name: 'Стадии воронки' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Сохранить', exact: true })).toBeDisabled();

  await page.getByRole('button', { name: 'Добавить стадию' }).click();
  await expect(page.getByLabel('Название')).toBeFocused();
  await expect(page.getByText('Проверьте название стадии')).toBeVisible();
  await page.getByLabel('Название').fill('предложение');
  await expect(page.getByText('Такая стадия уже есть, назовите иначе')).toBeVisible();
  await page.getByLabel('Название').fill('Замер');
  await page.getByRole('button', { name: 'Коричневый' }).click();
  await page.getByLabel('На этой стадии жду ответа клиента').check();
  await page.getByRole('button', { name: 'Выше' }).click();
  expect(await names(page)).toEqual([
    'Новый',
    'Связались',
    'В диалоге',
    'Диагностика',
    'Замер',
    'Предложение',
    'Ждём оплату',
    'Пауза',
    'Отказ',
  ]);
  await save(page);

  // карточка лида: переводим на свою стадию, метка «жду ответа» ставится сама
  await page.goto(`/app/leads?lead=${id}`);
  if (info.project.name.startsWith('mobile'))
    await page.getByRole('button', { name: /^Стадия: Новый/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Замер' }).last().click();
  await expect.poll(async () => (await getLead(page, id)).nextActionOwner).toBe('client');
  expect(await history(page, id)).toContain('Стадия: Новый → Замер');

  // фильтр «Всех лидов», поиск по названию стадии и колонка на «Воронке»
  await page.goto('/app/leads');
  await page.getByRole('group', { name: 'Стадия' }).getByRole('button', { name: 'Замер' }).click();
  await expect(page.getByText('Кофейня Зерно').first()).toBeVisible();
  await page.goto('/app/board?q=замер');
  await expect(page.getByRole('region', { name: 'Замер: 1' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('убрал стадию с лидами: спросила, куда перенести, лид на месте', async ({ page }) => {
  const id = await createLead(page, { name: 'Кофейня Зерно', stage: 'offer' });
  await page.goto('/app/stages');
  await row(page, 'Предложение')
    .getByRole('button', { name: /^Предложение/ })
    .click();
  await page.getByRole('button', { name: 'Убрать стадию' }).click();
  const ask = page.getByRole('dialog', { name: 'Куда перенести 1 лида?' });
  await expect(ask.getByLabel('Куда перенести лидов')).toHaveValue('diag');
  await ask.getByLabel('Куда перенести лидов').selectOption({ label: 'В диалоге' });
  await ask.getByRole('button', { name: 'Перенести и убрать' }).click();
  expect(await names(page)).not.toContain('Предложение');
  // до «Сохранить» в CRM всё по-старому
  expect((await getLead(page, id)).stage).toBe('offer');
  await save(page);
  expect((await getLead(page, id)).stage).toBe('replied');
  expect((await history(page, id)).at(-1)).toContain('стадию «Предложение» убрали');

  await page.getByRole('button', { name: 'Вернуть стадии как были сначала' }).click();
  await save(page);
  expect(await names(page)).toContain('Предложение');
});

test('порядок: мышью, пальцем и стрелками, закреплённые стоят на месте', async ({ page }, info) => {
  await page.goto('/app/stages');
  const grip = row(page, 'Предложение').getByRole('button', { name: /^Переставить/ });
  const from = (await grip.boundingBox())!;
  const target = (await row(page, 'В диалоге').boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  if (info.project.name.startsWith('mobile')) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, at?: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints: at === undefined ? [] : [{ x, y: at }],
      });
    await touch('touchStart', y);
    for (let i = 1; i <= 8; i += 1) await touch('touchMove', y + ((target.y + 4 - y) * i) / 8);
    await touch('touchEnd');
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, target.y + 4, { steps: 8 });
    await page.mouse.up();
  }
  await expect
    .poll(() => names(page).then((n) => n.slice(2, 5)))
    .toEqual(['Предложение', 'В диалоге', 'Диагностика']);
  await grip.focus();
  await page.keyboard.press('ArrowDown');
  await expect(grip).toBeFocused();
  expect((await names(page)).slice(2, 5)).toEqual(['В диалоге', 'Предложение', 'Диагностика']);
  await expect(page.getByRole('button', { name: /^Переставить «Новый»/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Переставить «Ждём оплату»/ })).toHaveCount(0);
});

test('ушёл с несохранённым: вопрос, «Сохранить» и «Не сохранять»', async ({ page }) => {
  await createLead(page, { name: 'Кофейня Зерно' });
  await page.goto('/app/stages');
  const rename = async (name: string) => {
    await row(page, 'Связались')
      .getByRole('button', { name: /^Связались/ })
      .click();
    await page.getByLabel('Название').fill(name);
  };
  const back = page.getByRole('main').getByRole('link', { name: 'Воронка' });
  const ask = page.getByRole('dialog', { name: 'Сохранить изменения?' });
  await rename('Дозвон');
  await back.click();
  await ask.getByRole('button', { name: 'Не сохранять' }).click();
  await expect(page.getByRole('heading', { name: 'Связались' })).toBeVisible();

  await page.getByRole('link', { name: 'Настроить стадии' }).click();
  await rename('Дозвон');
  await back.click();
  await expect(ask).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();
  await expect(page.getByLabel('Название')).toHaveValue('Дозвон');
  await back.click();
  await ask.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('heading', { name: 'Дозвон' })).toBeVisible();
});

test('стадии поменяли в другом месте: чужое не затирает', async ({ page }) => {
  await page.goto('/app/stages');
  await row(page, 'Связались')
    .getByRole('button', { name: /^Связались/ })
    .click();
  await page.getByLabel('Название').fill('Моё');
  const now = (await (await page.request.get('/api/v2/stages')).json()) as { updated: number };
  await page.request.put('/api/v2/stages', {
    data: {
      stages: DEFAULT_FUNNEL.map((s) => (s.key === 'wrote' ? { ...s, name: 'Чужое' } : s)),
      was: now.updated,
    },
    headers,
  });
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByText('Стадии уже поменяли в другом месте.')).toBeVisible();
  await page.getByRole('button', { name: 'Взять свежие' }).click();
  await expect.poll(() => names(page).then((n) => n[1])).toBe('Чужое');
});

test('экран без горизонтальной прокрутки, есть вход из «Настроек»', async ({ page }) => {
  await page.goto('/app/settings');
  await page.getByRole('link', { name: 'Настроить стадии' }).click();
  await row(page, 'Диагностика')
    .getByRole('button', { name: /^Диагностика/ })
    .click();
  await expect(page.getByLabel('Название')).toBeVisible();
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBeLessThanOrEqual(0);
});
