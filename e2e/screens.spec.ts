import { expect, test } from '@playwright/test';
import { createLead, login, PASSWORD, TESTER, today, watchConsole } from './helpers';

const ROUTES = [
  '/app/',
  '/app/board',
  '/app/leads',
  '/app/leads?owner=client',
  '/app/projects',
  '/app/projects?view=tasks',
  '/app/sites',
  '/app/data',
  '/app/more',
  '/app/ai',
];
const LONG_DASHES = /[–—]/;

test.describe('вход', () => {
  test('без входа страницы уводят на вход, API отвечает 401', async ({ page, request }) => {
    const api = await request.get('/api/v2/leads');
    expect(api.status()).toBe(401);
    await page.goto('/app/');
    await expect(page).toHaveURL(/login\.html/);
  });

  test('неверный пароль не пускает, верный пускает', async ({ page }) => {
    await login(page); // гарантирует, что тестовый человек создан
    await page.context().clearCookies();
    await page.goto('/login.html');
    await page.locator('#lg').fill(TESTER);
    await page.locator('input[type=password]').fill('неверный-пароль');
    await page.keyboard.press('Enter');
    await expect(page.locator('#err')).toHaveText('Неверный логин или пароль.');
    await expect(page).toHaveURL(/login\.html/);
    await page.locator('input[type=password]').fill(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page).not.toHaveURL(/login\.html/);
  });
});

test.describe('главная и старый интерфейс', () => {
  test('без входа главная ведёт на вход, после входа на новую CRM, старая доступна по /old.html', async ({
    page,
    request,
  }) => {
    const anon = await request.get('/', { maxRedirects: 0 });
    expect(anon.status()).toBe(302);
    expect(anon.headers()['location']).toContain('/login.html');
    await login(page);
    await page.goto('/');
    await expect(page).toHaveURL(/\/app\/$/);
    const old = await page.request.get('/old.html');
    expect(old.status()).toBe(200);
    expect(await old.text()).toContain('Tamam');
  });
});

test.describe('экраны', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('на каждом экране нет ошибок консоли, горизонтальной прокрутки и длинных тире', async ({
    page,
  }) => {
    await createLead(page, {
      name: 'Тест Экран',
      stage: 'new',
      nextDate: today(-1),
      nextActionType: 'message',
      next: 'Написать',
    });
    const errors = watchConsole(page);
    for (const route of ROUTES) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `горизонтальная прокрутка на ${route}`).toBeLessThanOrEqual(0);
      const text = await page.evaluate(() => document.body.innerText);
      expect(LONG_DASHES.test(text), `длинное тире на ${route}`).toBe(false);
    }
    expect(errors).toEqual([]);
  });
});
