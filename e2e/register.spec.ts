import { expect, request, test, type Browser, type Page } from '@playwright/test';
import { login, ORIGIN, watchConsole } from './helpers';

const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };
const PASS = 'Join-pass-2026';
const NEW_PASS = 'Fresh-pass-2027';
const CODE_RE = /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/;

/** Логин с именем проекта: сценарии идут на 1440 и на 390 в одной базе. */
const who = (prefix: string, project: string) => `${prefix}-${project.replace(/\D/g, '')}`;

/** Владелец (тестовый человек, он первый в базе) создаёт ссылку-приглашение. */
async function newInvite(owner: Page): Promise<string> {
  const me = (await (await owner.request.get('/api/me')).json()) as { user: { owner: boolean } };
  expect(me.user.owner).toBe(true);
  const res = await owner.request.post('/api/v2/invites', {
    data: { note: 'e2e', maxUses: 5, days: 3 },
    headers,
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { item: { code: string } }).item.code;
}

/** Человек, зарегистрированный по ссылке через API: его код восстановления. */
async function registered(owner: Page, name: string): Promise<string> {
  const code = await newInvite(owner);
  const api = await request.newContext({ baseURL: ORIGIN });
  const res = await api.post('/api/register', {
    data: { code, name: 'Али Тестов', login: name, email: `${name}@example.com`, password: PASS },
    headers,
  });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { recoveryCode: string };
  await api.dispose();
  return body.recoveryCode;
}

/** Чистый браузер без входа: так страницу видит новый человек. */
async function guest(browser: Browser, viewport: { width: number; height: number } | null) {
  const context = await browser.newContext({ baseURL: ORIGIN, viewport });
  return { context, page: await context.newPage() };
}

const noSideScroll = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

const tryLogin = async (name: string, password: string) => {
  const api = await request.newContext({ baseURL: ORIGIN });
  const res = await api.post('/api/login', { data: { login: name, password }, headers });
  await api.dispose();
  return res.status();
};

test.describe('регистрация и восстановление пароля', () => {
  test.setTimeout(120_000);

  test('по ссылке-приглашению человек регистрируется сам, получает код и свою пустую CRM', async ({
    page,
    browser,
  }, info) => {
    await login(page);
    const code = await newInvite(page);
    const name = who('join', info.project.name);

    const { context, page: fresh } = await guest(browser, page.viewportSize());
    const errors = watchConsole(fresh);
    await fresh.goto(`/join/${code}`);
    await expect(fresh.getByRole('heading', { name: 'Регистрация в CRM' })).toBeVisible();
    await noSideScroll(fresh);

    // пустая форма не уходит, ошибки стоят у полей
    await fresh.getByRole('button', { name: 'Создать аккаунт' }).click();
    await expect(fresh.getByText('Напишите имя.')).toBeVisible();

    await fresh.locator('#nm').fill('Али2 Тестов'); // цифра в имени убирается сама
    await expect(fresh.locator('#nm')).toHaveValue('Али Тестов');
    await fresh.locator('#lg').fill(name.toUpperCase());
    await expect(fresh.locator('#lg')).toHaveValue(name);
    await fresh.locator('#em').fill(`${name}@example.com`);
    await fresh.locator('#pw').fill(PASS);
    await fresh.getByRole('button', { name: 'Контакты для связи (по желанию)' }).click();
    await fresh.locator('#tg').fill('@ali_testov');
    await fresh.locator('#wa').fill('9001234567');
    await expect(fresh.locator('#wa')).toHaveValue('900 123 45 67');
    await fresh.getByRole('button', { name: 'Создать аккаунт' }).click();

    // код восстановления показывается один раз, дальше пускает только после отметки «сохранил»
    await expect(
      fresh.getByRole('heading', { name: 'Сохраните код восстановления' }),
    ).toBeVisible();
    await expect(fresh.locator('#code')).toHaveText(CODE_RE);
    await noSideScroll(fresh);
    const enter = fresh.getByRole('button', { name: 'Открыть CRM' });
    await expect(enter).toBeDisabled();
    await fresh.getByLabel('Я сохранил код').check();
    await enter.click();

    // своя пустая CRM с мастером знакомства, чужих лидов и приглашений нет
    await expect(fresh.getByRole('dialog', { name: 'Знакомство' })).toBeVisible();
    const leads = (await (await fresh.request.get('/api/v2/leads')).json()) as {
      items: unknown[];
    };
    expect(leads.items).toHaveLength(0);
    expect((await fresh.request.get('/api/v2/invites')).status()).toBe(403);
    // единственная ожидаемая ошибка консоли: проверка «не вошёл ли уже» на странице регистрации
    expect(errors.filter((e) => !e.includes('401'))).toEqual([]);

    // вошедший человек по этой же ссылке второй аккаунт не заводит
    await fresh.goto(`/join/${code}`);
    await expect(fresh.getByRole('heading', { name: 'Вы уже вошли' })).toBeVisible();
    await context.close();

    // владелец видит человека и его контакты в «Настройках»
    await page.goto('/app/settings');
    const row = page.locator('section[aria-labelledby="people-title"] > div').filter({
      hasText: name,
    });
    await expect(row).toContainText('Али Тестов');
    await expect(row).toContainText(`${name}@example.com`);
    await expect(row.getByRole('link', { name: 'Telegram: @ali_testov' })).toBeVisible();
    await expect(row.getByRole('link', { name: 'WhatsApp: +79001234567' })).toBeVisible();
    await noSideScroll(page);
  });

  test('ссылка-приглашение с неверным кодом не пускает', async ({ browser, page }) => {
    const { context, page: fresh } = await guest(browser, page.viewportSize());
    await fresh.goto('/join/no-such-code');
    await expect(fresh.getByRole('heading', { name: 'Ссылка не работает' })).toBeVisible();
    await context.close();
  });

  test('забыли пароль: по логину и коду восстановления человек сам задаёт новый пароль', async ({
    page,
    browser,
  }, info) => {
    await login(page);
    const name = who('code', info.project.name);
    const recovery = await registered(page, name);

    const { context, page: fresh } = await guest(browser, page.viewportSize());
    await fresh.goto('/login.html');
    await fresh.getByRole('link', { name: 'Забыли пароль?' }).click();
    await expect(fresh.getByRole('heading', { name: 'Забыли пароль?' })).toBeVisible();
    await noSideScroll(fresh);

    // неверный код: понятная ошибка, пароль не меняется
    await fresh.locator('#lg').fill(name);
    await fresh.locator('#cd').fill('aaaa aaaa aaaa aaaa');
    await expect(fresh.locator('#cd')).toHaveValue('AAAA-AAAA-AAAA-AAAA');
    await fresh.locator('#pw').fill(NEW_PASS);
    await fresh.getByRole('button', { name: 'Сохранить новый пароль' }).click();
    await expect(fresh.locator('#err')).toHaveText('Логин или код не подходят. Проверьте оба.');
    expect(await tryLogin(name, PASS)).toBe(200);

    // верный код, введённый строчными и без дефисов
    await fresh.locator('#cd').fill(recovery.toLowerCase().replace(/-/g, ''));
    await expect(fresh.locator('#cd')).toHaveValue(recovery);
    await fresh.getByRole('button', { name: 'Сохранить новый пароль' }).click();
    await expect(fresh.getByRole('heading', { name: 'Пароль изменён' })).toBeVisible();
    await expect(fresh.locator('#code')).toHaveText(CODE_RE);
    expect(await fresh.locator('#code').textContent()).not.toBe(recovery);
    await fresh.getByLabel('Я сохранил код').check();
    await fresh.getByRole('button', { name: 'Открыть CRM' }).click();
    await expect(fresh).toHaveURL(/\/app\//);
    await context.close();

    expect(await tryLogin(name, PASS)).toBe(401);
    expect(await tryLogin(name, NEW_PASS)).toBe(200);
  });

  test('владелец сбрасывает пароль: одноразовая ссылка, человек задаёт пароль сам', async ({
    page,
    browser,
  }, info) => {
    await login(page);
    const name = who('link', info.project.name);
    await registered(page, name);

    await page.goto('/app/settings');
    const row = page.locator('section[aria-labelledby="people-title"] > div').filter({
      hasText: name,
    });
    await row.getByRole('button', { name: 'Сбросить пароль' }).click();
    const link = (await row.getByRole('status').locator('span').first().textContent()) ?? '';
    expect(link).toMatch(/\/reset\/[0-9a-f]{64}$/);
    await noSideScroll(page);
    // пока человек не открыл ссылку, старый пароль действует
    expect(await tryLogin(name, PASS)).toBe(200);

    // владелец открыл ссылку сам, не выходя из CRM: чужой пароль случайно не меняется
    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Вы вошли под другим логином' })).toBeVisible();

    const { context, page: fresh } = await guest(browser, page.viewportSize());
    await fresh.goto(link);
    await expect(fresh.getByRole('heading', { name: 'Новый пароль' })).toBeVisible();
    await expect(fresh.locator('#lead')).toContainText(name);
    await expect(fresh.locator('#lg')).toBeHidden();
    await fresh.locator('#pw').fill('short');
    await fresh.getByRole('button', { name: 'Сохранить новый пароль' }).click();
    await expect(fresh.getByText('Пароль от 8 знаков.')).toBeVisible();
    await fresh.locator('#pw').fill(NEW_PASS);
    await fresh.getByRole('button', { name: 'Сохранить новый пароль' }).click();
    await expect(fresh.getByRole('heading', { name: 'Пароль изменён' })).toBeVisible();
    await expect(fresh.locator('#code')).toHaveText(CODE_RE);
    // сработавшая ссылка убрана из адресной строки
    await expect(fresh).toHaveURL(/\/reset$/);
    await fresh.getByLabel('Я сохранил код').check();
    await fresh.getByRole('button', { name: 'Открыть CRM' }).click();
    await expect(fresh).toHaveURL(/\/app\//);

    expect(await tryLogin(name, PASS)).toBe(401);
    expect(await tryLogin(name, NEW_PASS)).toBe(200);

    // второй раз ссылка не работает
    await fresh.context().clearCookies();
    await fresh.goto(link);
    await expect(fresh.getByRole('heading', { name: 'Ссылка не работает' })).toBeVisible();
    await context.close();
  });

  test('в «Профиле» человек создаёт новый код восстановления, только зная пароль', async ({
    page,
  }, info) => {
    await login(page);
    const name = who('prof', info.project.name);
    const old = await registered(page, name);

    // входим этим человеком в том же окне
    await page.context().clearCookies();
    const entered = await page.request.post('/api/login', {
      data: { login: name, password: PASS },
      headers,
    });
    expect(entered.ok()).toBeTruthy();
    await page.request.patch('/api/me/settings', {
      data: { notify: false, profile: { onboarding: 'done', tour: true } },
      headers,
    });

    await page.goto('/app/profile');
    const card = page.locator('section[aria-labelledby="recovery-title"]');
    await expect(card).toContainText('Нынешний код создан');
    await card.locator('input[type=password]').fill('wrong-pass-1');
    await card.getByRole('button', { name: 'Создать новый код' }).click();
    await expect(card.getByText('Пароль указан неверно.')).toBeVisible();

    await card.locator('input[type=password]').fill(PASS);
    await card.getByRole('button', { name: 'Создать новый код' }).click();
    const shown = card.getByLabel('Код восстановления', { exact: true });
    await expect(shown).toHaveText(CODE_RE);
    expect(await shown.textContent()).not.toBe(old);
    await noSideScroll(page);
    await card.getByRole('button', { name: 'Я сохранил код' }).click();
    await expect(shown).toBeHidden();
  });
});
