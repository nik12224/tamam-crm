import { expect, request, test } from '@playwright/test';
import { addUser, createLead, login, ORIGIN } from './helpers';

const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };
const TEMP = 'Temp-pass-1x';
const NEW_PASS = 'Brand-new-pass-7';
const WRONG_ATTEMPTS = 5;

/** Логин с именем проекта: сценарии идут на 1440 и на 390 в одной базе. */
const who = (prefix: string, project: string) => `${prefix}-${project.replace(/\D/g, '')}`;

test.describe('люди и сессии', () => {
  test.setTimeout(120_000);

  test('первый вход: временный пароль обязательно меняется, потом обычный вход', async ({
    page,
  }, info) => {
    const name = who('forced', info.project.name);
    addUser(name, TEMP);
    await page.goto('/login.html');
    await page.locator('#lg').fill(name);
    await page.locator('input[type=password]').fill(TEMP);
    await page.keyboard.press('Enter');

    // до смены пароля данные закрыты
    await expect(page.getByRole('heading', { name: 'Задайте свой пароль' })).toBeVisible();
    expect((await page.request.get('/api/v2/leads')).status()).toBe(403);

    const fields = page.locator('input[type=password]');
    await fields.nth(0).fill(TEMP);
    await fields.nth(1).fill('short');
    await fields.nth(2).fill('short');
    await page.getByRole('button', { name: 'Сохранить и войти' }).click();
    await expect(page.getByText('Пароль короче 8 знаков.')).toBeVisible();

    await fields.nth(1).fill(NEW_PASS);
    await fields.nth(2).fill(NEW_PASS);
    await page.getByRole('button', { name: 'Сохранить и войти' }).click();
    // новый человек без лидов: мастер настройки открывается сам
    await expect(page.getByRole('dialog', { name: 'Знакомство' })).toBeVisible();
    await page.getByRole('button', { name: 'Пропустить' }).click();
    await expect(page.getByRole('heading', { name: 'Сегодня' }).first()).toBeVisible();
    expect((await page.request.get('/api/v2/leads')).status()).toBe(200);

    // «Выйти на всех устройствах»: сессия закрыта, старый временный пароль уже не работает
    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Выйти на всех устройствах' }).click();
    await expect(page).toHaveURL(/login\.html/);
    expect((await page.request.get('/api/me')).status()).toBe(401);
    const old = await page.request.post('/api/login', {
      data: { login: name, password: TEMP },
      headers,
    });
    expect(old.status()).toBe(401);
    const fresh = await page.request.post('/api/login', {
      data: { login: name, password: NEW_PASS },
      headers,
    });
    expect(fresh.ok()).toBeTruthy();
  });

  test('после пяти неверных паролей вход закрыт на время, даже с верным паролем', async ({
    request: api,
  }, info) => {
    const name = who('lock', info.project.name);
    addUser(name, TEMP);
    // свой адрес в заголовке: блокировка по адресу не заденет остальные сценарии
    const ip = `10.7.${info.project.name.length}.9`;
    const send = (password: string) =>
      api.post('/api/login', {
        data: { login: name, password },
        headers: { ...headers, 'CF-Connecting-IP': ip },
      });
    for (let i = 0; i < WRONG_ATTEMPTS; i++) expect((await send('nope-nope-1')).status()).toBe(401);
    const locked = await send(TEMP);
    expect(locked.status()).toBe(429);
    expect(((await locked.json()) as { retryAfter: number }).retryAfter).toBeGreaterThan(0);
  });

  test('у каждого свои лиды: второй человек не видит чужих ни списком, ни по ссылке', async ({
    page,
  }, info) => {
    await login(page);
    const leadId = await createLead(page, { name: 'Секретный лид владельца' });

    const name = who('peer', info.project.name);
    addUser(name, TEMP);
    const peer = await request.newContext({ baseURL: ORIGIN });
    expect(
      (await peer.post('/api/login', { data: { login: name, password: TEMP }, headers })).ok(),
    ).toBeTruthy();
    expect(
      (
        await peer.post('/api/me/password', {
          data: { current: TEMP, next: NEW_PASS },
          headers,
        })
      ).ok(),
    ).toBeTruthy();

    const list = (await (await peer.get('/api/v2/leads')).json()) as { items: unknown[] };
    expect(list.items).toHaveLength(0);
    expect((await peer.get(`/api/v2/leads/${leadId}`)).status()).toBe(404);
    expect((await peer.get(`/api/v2/leads/${leadId}/history`)).status()).toBe(404);
    expect(
      (await peer.patch(`/api/v2/leads/${leadId}`, { data: { name: 'Взлом' }, headers })).status(),
    ).toBe(404);
    expect((await peer.delete(`/api/v2/leads/${leadId}`, { headers })).status()).toBe(404);
    const search = (await (await peer.get('/api/v2/leads?q=Секретный')).json()) as {
      items: unknown[];
    };
    expect(search.items).toHaveLength(0);
    const legacy = (await (await peer.get('/api/leads')).json()) as { id: string }[];
    expect(legacy.some((l) => l.id === leadId)).toBe(false);
    // старый импорт с чужим номером записи не перезаписывает лида владельца
    await peer.put(`/api/leads/${leadId}`, { data: { name: 'Подмена' }, headers });
    const mine = (await (await page.request.get(`/api/v2/leads/${leadId}`)).json()) as {
      lead: { name: string };
    };
    expect(mine.lead.name).toBe('Секретный лид владельца');
    await peer.dispose();
  });
});
