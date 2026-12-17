import { expect, test, type Page } from '@playwright/test';
import { addUser, createLead, login, ORIGIN, watchConsole } from './helpers';

const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };
const TEMP = 'Temp-pass-1x';
const NEW_PASS = 'Brand-new-pass-7';
const who = (prefix: string, project: string) => `${prefix}-${project.replace(/\D/g, '')}`;

/** Новый человек: вход по временному паролю, смена пароля, мастер открывается сам. */
async function freshPerson(page: Page, name: string): Promise<void> {
  addUser(name, TEMP);
  await page.goto('/login.html');
  await page.locator('#lg').fill(name);
  await page.locator('input[type=password]').fill(TEMP);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Задайте свой пароль' })).toBeVisible();
  const fields = page.locator('input[type=password]');
  await fields.nth(0).fill(TEMP);
  await fields.nth(1).fill(NEW_PASS);
  await fields.nth(2).fill(NEW_PASS);
  await page.getByRole('button', { name: 'Сохранить и войти' }).click();
}

const noOverflow = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'нет горизонтальной прокрутки',
  ).toBe(true);

test.describe('мастер настройки и экскурсия', () => {
  test.setTimeout(120_000);

  test('новый человек проходит мастер, профиль читает нейросеть, экскурсия подсвечивает элементы', async ({
    page,
    request,
  }, info) => {
    const errors = watchConsole(page);
    await freshPerson(page, who('wiz', info.project.name));
    const dialog = page.getByRole('dialog', { name: 'Знакомство' });
    await expect(dialog).toBeVisible();
    await noOverflow(page);

    // шаг 1: название обязательно
    const name = page.getByLabel('Как называется ваша студия или компания');
    await name.fill('');
    await page.getByRole('button', { name: 'Дальше' }).click();
    await expect(page.getByRole('alert')).toContainText('Напишите название');
    await name.fill('Студия Тест');
    await page.getByRole('button', { name: 'Дальше' }).click();

    // шаг 2: без ниши дальше нельзя
    await expect(page.getByRole('dialog', { name: 'Чем занимаетесь' })).toBeVisible();
    await page.getByRole('button', { name: 'Дальше' }).click();
    await expect(page.getByRole('alert')).toContainText('Выберите нишу');
    await page.getByRole('radio', { name: 'Сайты и боты' }).click();
    await page.getByLabel('Чем занимаетесь своими словами').fill('Делаю сайты для кофеен');
    await page.getByRole('button', { name: 'Дальше' }).click();

    // шаг 3: два вопроса об опыте, подсказка меняется
    await expect(page.getByRole('dialog', { name: 'Ваш опыт' })).toBeVisible();
    await page.getByRole('button', { name: 'Дальше' }).click();
    await expect(page.getByRole('alert')).toContainText('оба вопроса');
    await page.getByRole('radio', { name: /Только учусь/ }).click();
    await page.getByRole('radio', { name: /Пробовал/ }).click();
    await expect(page.getByText('Сначала 2-3 демо для портфолио')).toBeVisible();
    await noOverflow(page);
    await page.getByRole('button', { name: 'Дальше' }).click();

    // шаг 4: каналы и норма
    await expect(page.getByRole('dialog', { name: 'Клиенты и темп' })).toBeVisible();
    await page.getByRole('button', { name: 'Telegram' }).click();
    await page.getByRole('radio', { name: '30' }).click();
    await page.getByRole('button', { name: 'Дальше' }).click();

    // шаг 5: воронка, потом итог
    await expect(page.getByRole('dialog', { name: 'Как работает воронка' })).toBeVisible();
    await page.getByRole('button', { name: 'Готово' }).click();
    await expect(page.getByRole('dialog', { name: 'Готово' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Готово' })).toContainText('Студия Тест');
    await noOverflow(page);

    // всё сохранено на сервере
    const saved = (await (await page.request.get('/api/me/settings')).json()) as {
      settings: { brandName: string; touchGoal: number; profile: Record<string, unknown> };
    };
    expect(saved.settings.brandName).toBe('Студия Тест');
    expect(saved.settings.touchGoal).toBe(30);
    expect(saved.settings.profile).toMatchObject({
      niche: 'web',
      about: 'Делаю сайты для кофеен',
      skill: 0,
      sales: 1,
      channels: ['telegram'],
      onboarding: 'done',
    });

    // нейросеть этого человека читает профиль
    const made = await page.request.post('/api/v2/ai/tokens', {
      headers,
      data: { name: 'Claude', kind: 'claude', permissions: ['read'] },
    });
    const token = ((await made.json()) as { token: string }).token;
    const prof = await request.get('/api/ai/profile', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(await prof.json()).toMatchObject({
      configured: true,
      company: 'Студия Тест',
      niche: 'Сайты и боты',
      skill: 'Только учусь',
      channels: ['Telegram'],
      touchesPerDay: 30,
    });

    // экскурсия: на каждом шаге подсвечено то, о чём говорит подсказка
    await createLead(page, {
      name: 'Лид экскурсии',
      phone: '+7 900 555-00-0' + (info.project.name.startsWith('mobile') ? '1' : '2'),
      next: 'Написать',
      nextDate: new Date().toISOString().slice(0, 10),
      nextActionType: 'message',
      nextActionOwner: 'me',
    });
    await page.getByRole('button', { name: 'Показать, как тут всё устроено' }).click();
    // подсказка одна и та же, меняется только заголовок шага
    const tour = page.locator('[aria-labelledby="tour-title"]');
    await expect(tour).toContainText('Новый лид');
    for (const title of ['Следующий шаг', 'Кнопка «Готово»', 'Касания за день']) {
      await tour.getByRole('button', { name: 'Далее' }).click();
      await expect(tour).toContainText(title);
    }
    await tour.getByRole('button', { name: 'Далее' }).click();
    const last = tour;
    await expect(last).toContainText('Нейросети');
    // подсветка попала в элемент и помещается на экране
    const hole = page.locator('[class*="Tour__hole"]');
    await expect(hole).toBeVisible();
    const box = (await hole.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.width).toBeGreaterThan(10);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
    await noOverflow(page);
    await last.getByRole('button', { name: 'Закрыть' }).click();
    await expect(last).toBeHidden();
    const after = (await (await page.request.get('/api/me/settings')).json()) as {
      settings: { profile: { tour: boolean } };
    };
    expect(after.settings.profile.tour).toBe(true);
    expect(errors).toEqual([]);
  });

  test('«Пропустить» закрывает мастер и больше он сам не открывается', async ({ page }, info) => {
    await freshPerson(page, who('skip', info.project.name));
    await expect(page.getByRole('dialog', { name: 'Знакомство' })).toBeVisible();
    await page.getByRole('button', { name: 'Пропустить' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    const s = (await (await page.request.get('/api/me/settings')).json()) as {
      settings: { profile: { onboarding: string } };
    };
    expect(s.settings.profile.onboarding).toBe('skipped');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Сегодня' }).first()).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // из «Настроек» мастер можно пройти заново, ответы уже подставлены
    await page.goto('/app/settings');
    await page.getByRole('button', { name: 'Пройти настройку заново' }).click();
    await expect(page.getByRole('dialog', { name: 'Знакомство' })).toBeVisible();
  });

  test('раздел «Нейросети» просит сначала настроить CRM, потом показывает «CRM настроена»', async ({
    page,
  }, info) => {
    await login(page, { onboarding: 'new' });
    // с лидами мастер сам не открывается, видна только плашка в «Нейросетях»
    await createLead(page, {
      name: 'Лид против автооткрытия',
      phone: '+7 900 444-00-0' + (info.project.name.startsWith('mobile') ? '1' : '2'),
    });
    await page.goto('/app/ai');
    await expect(page.getByText('Сначала настройте CRM')).toBeVisible();
    await page.getByRole('button', { name: 'Пройти настройку' }).click();
    await expect(page.getByRole('dialog', { name: 'Знакомство' })).toBeVisible();
    await page.keyboard.press('Escape');
    await login(page);
    await page.goto('/app/ai');
    await expect(page.getByText('CRM настроена')).toBeVisible();
  });
});

test.describe('поиск клиентов нейросетью', () => {
  test('лид с источником помечен «Проверить», подтверждается кнопкой, права токена меняются', async ({
    page,
    request,
  }, info) => {
    await login(page);
    const errors = watchConsole(page);
    const made = await page.request.post('/api/v2/ai/tokens', {
      headers,
      data: { name: `Поиск ${info.project.name}`, kind: 'claude', permissions: ['read', 'create'] },
    });
    const body = (await made.json()) as { token: string; item: { id: string } };
    const auth = { Authorization: `Bearer ${body.token}` };
    const phone = '+994 50 777-00-' + (info.project.name.startsWith('mobile') ? '11' : '22');
    const title = `Найденная Кофейня ${info.project.name}`;
    const res = await request.post('/api/ai/leads', {
      headers: auth,
      data: { name: title, phone, city: 'Баку', source: 'https://example.test/firm/1' },
    });
    expect(res.status()).toBe(201);
    const id = ((await res.json()) as { lead: { id: string; aiFound: boolean } }).lead.id;
    // тот же номер второй раз: дубликат не создаётся
    const dup = await request.post('/api/ai/leads', {
      headers: auth,
      data: { name: 'Повтор', phone, source: 'https://example.test/firm/2' },
    });
    expect(dup.status()).toBe(409);

    // фильтр «Проверить» показывает его с меткой
    await page.goto('/app/leads');
    await page.getByRole('button', { name: /^Проверить/ }).click();
    const row = page.getByRole('row', { name: new RegExp(title) });
    await expect(row).toBeVisible();
    await expect(row.getByText('Проверить')).toBeVisible();

    // карточка: источник открывается ссылкой, «Всё верно» снимает метку
    await page.goto(`/app/leads?lead=${id}`);
    await expect(page.getByText('Найден нейросетью (')).toBeVisible();
    const src = page.getByRole('link', { name: 'Открыть источник' });
    await expect(src).toHaveAttribute('href', 'https://example.test/firm/1');
    await expect(src).toHaveAttribute('rel', /noopener/);
    await page.getByRole('button', { name: 'Всё верно' }).click();
    await expect(page.getByText('Найден нейросетью (')).toBeHidden();
    const got = (await (await page.request.get(`/api/v2/leads/${id}`)).json()) as {
      lead: { extra: Record<string, unknown> };
    };
    expect(got.lead.extra.aiFound).toBeUndefined();

    // права существующего токена меняются без новой ссылки
    await page.goto('/app/ai');
    const card = page
      .locator('div', { hasText: `Поиск ${info.project.name}` })
      .filter({ has: page.getByRole('button', { name: 'Изменить доступ' }) })
      .last();
    await card.getByRole('button', { name: 'Изменить доступ' }).click();
    await page.getByLabel(/править данные лида/).check();
    await page.getByRole('button', { name: 'Сохранить' }).click();
    await expect(page.getByText('Доступ обновлён')).toBeVisible();
    const patched = await request.patch(`/api/ai/leads/${id}`, {
      headers: auth,
      data: { city: 'Гянджа' },
    });
    expect(patched.status()).toBe(200);
    expect(errors).toEqual([]);
  });
});
