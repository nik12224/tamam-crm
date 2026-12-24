import { expect, test, type Page } from '@playwright/test';
import { createLead, getLead, history, login, today } from './helpers';

const MAIN = '79001112233';
const DIRECTOR_TAIL = '790044455';
/** Шапка на телефоне в одну строку: не выше этого. */
const MOBILE_HEADER_ROW_PX = 72;
/** Поле со шрифтом меньше 16 px Safari на iPhone увеличивает само. */
const SAFARI_NO_ZOOM_PX = 16;
/** Сдвиг строки пальцем, после которого срабатывает действие (с запасом от порога 64). */
const SWIPE_PX = 110;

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

  test('шапка в одну строку, липнет при прокрутке, поиск открывается по лупе', async ({ page }) => {
    for (let i = 0; i < 14; i++) await createLead(page, { name: `Тест Лента ${i}` });
    await page.goto('/app/leads');
    await expect(page.getByText('Тест Лента 13').first()).toBeVisible();
    const header = page.locator('header').first();
    expect((await header.boundingBox())?.height ?? 999).toBeLessThan(MOBILE_HEADER_ROW_PX);
    await page.mouse.wheel(0, 700);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    const box = await header.boundingBox();
    expect(box?.y ?? 999).toBeLessThan(MOBILE_HEADER_ROW_PX);
    expect(box?.height ?? 999).toBeLessThan(MOBILE_HEADER_ROW_PX);

    // лупа открывает поле на месте заголовка; шрифт от 16 px, иначе Safari увеличит страницу
    await header.getByRole('button', { name: 'Найти лида' }).click();
    const input = header.getByRole('searchbox', { name: 'Найти лида' });
    await expect(input).toBeFocused();
    expect(await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(
      SAFARI_NO_ZOOM_PX,
    );
    await input.fill('Лента 13');
    await expect(page.getByText('Тест Лента 12')).toHaveCount(0);
    await header.getByRole('button', { name: 'Закрыть поиск' }).click();
    await expect(header.getByRole('heading', { name: 'Все лиды' })).toBeVisible();
    await expect(page.getByText('Тест Лента 12').first()).toBeVisible();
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

test.describe('телефон: карточка лида', () => {
  test.skip(({ isMobile }) => !isMobile, 'только для мобильного проекта');

  test('действия закреплены внизу, «Готово» открывает лист с лентами', async ({ page }) => {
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
    await expect(dialog.getByRole('link', { name: /WhatsApp/ }).last()).toBeInViewport();
    await expect(dialog.getByRole('link', { name: 'Позвонить' })).toBeInViewport();
    const done = dialog.getByRole('button', { name: 'Готово' }).last();
    await expect(done).toBeInViewport();
    await done.click();
    // итог уже выбран лентой, клавиатура сама не открывается
    const quick = page.getByRole('group', { name: 'Быстрый итог' });
    await expect(quick.getByRole('button', { name: 'Написал' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByPlaceholder('Итог: что получилось')).toHaveCount(0);
    await page.getByRole('button', { name: 'Сохранить шаг' }).click();
    await expect.poll(async () => (await history(page, id)).join(' | ')).toContain('Написал');
  });

  test('стадия меняется одной кнопкой через лист', async ({ page }) => {
    const id = await createLead(page, { name: 'Тест Стадия Кнопка', stage: 'new' });
    await page.goto(`/app/leads?lead=${id}`);
    await page.getByRole('button', { name: /^Стадия: Новый/ }).click();
    await page
      .getByRole('dialog', { name: 'Стадия' })
      .getByRole('button', { name: 'В диалоге' })
      .click();
    await expect.poll(async () => (await getLead(page, id)).stage).toBe('replied');
    await expect(page.getByRole('button', { name: /^Стадия: В диалоге/ })).toBeVisible();
  });

  test('свайп вниз закрывает карточку', async ({ page }) => {
    const id = await createLead(page, { name: 'Тест Свайп Вниз' });
    await page.goto(`/app/leads?lead=${id}`);
    await expect(page.getByRole('dialog')).toBeVisible();
    // свайп вниз шлёт Esc с самого документа: раньше на этом карточка падала с ошибкой
    await page.evaluate(() =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    );
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('телефон: строка дела в «Сегодня»', () => {
  test.skip(({ isMobile }) => !isMobile, 'только для мобильного проекта');

  /** Ведёт пальцем по строке вбок на dx и отпускает. */
  const swipe = (page: Page, name: string, dx: number) =>
    page
      .locator('[data-swipe-body]', { hasText: name })
      .locator('..')
      .evaluate((row, shift) => {
        const b = row.getBoundingClientRect();
        const y = b.top + b.height / 2;
        const x0 = b.left + b.width / 2;
        const send = (type: string, x: number) =>
          row.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              isPrimary: true,
              pointerId: 3,
              pointerType: 'touch',
              clientX: x,
              clientY: y,
            }),
          );
        send('pointerdown', x0);
        for (let k = 1; k <= 5; k++) send('pointermove', x0 + (shift * k) / 5);
        send('pointerup', x0 + shift);
      }, dx);

  test('справа налево открывает «Готово», итог сохраняется без клавиатуры', async ({ page }) => {
    const id = await createLead(page, {
      name: 'Тест Свайп Готово',
      phone: '+7 900 555-01-01',
      next: 'Позвонить и назвать цену',
      nextDate: today(),
      nextActionOwner: 'me',
      nextActionType: 'call',
    });
    await page.goto('/app');
    await expect(page.getByRole('button', { name: 'Тест Свайп Готово' })).toBeVisible();
    await swipe(page, 'Тест Свайп Готово', -SWIPE_PX);
    const quick = page.getByRole('group', { name: 'Быстрый итог' });
    await expect(quick.getByRole('button', { name: 'Созвонились' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // карточка лида при свайпе не открылась
    await expect(page).not.toHaveURL(/lead=/);
    await quick.getByRole('button', { name: 'Не дозвонился' }).click();
    await page.getByRole('button', { name: 'Сохранить шаг' }).click();
    await expect.poll(async () => (await history(page, id)).join(' | ')).toContain('Не дозвонился');
  });

  test('слева направо открывает «Написать», нажатие открывает карточку', async ({ page }) => {
    const id = await createLead(page, {
      name: 'Тест Свайп Написать',
      phone: '+7 900 555-02-02',
      links: ['https://t.me/tamam_test_swipe'],
      next: 'Написать',
      nextDate: today(),
      nextActionOwner: 'me',
      nextActionType: 'message',
    });
    await page.goto('/app');
    await expect(page.getByRole('button', { name: 'Тест Свайп Написать' })).toBeVisible();
    await swipe(page, 'Тест Свайп Написать', SWIPE_PX);
    // способов связи два: лист с выбором, а не сразу чужой сайт
    const sheet = page.getByRole('dialog', { name: /Написать: Тест Свайп Написать/ });
    await expect(sheet.getByRole('link', { name: 'WhatsApp' })).toBeVisible();
    await expect(sheet.getByRole('link', { name: 'Telegram' })).toBeVisible();
    await expect(page).not.toHaveURL(/lead=/);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await page.locator('[data-swipe-body]', { hasText: 'Тест Свайп Написать' }).click();
    await expect(page).toHaveURL(new RegExp(`lead=${id}`));
  });

  test('короткий сдвиг и движение вниз ничего не открывают', async ({ page }) => {
    await createLead(page, {
      name: 'Тест Свайп Мимо',
      next: 'Написать',
      nextDate: today(),
      nextActionOwner: 'me',
      nextActionType: 'message',
    });
    await page.goto('/app');
    await expect(page.getByRole('button', { name: 'Тест Свайп Мимо' })).toBeVisible();
    await swipe(page, 'Тест Свайп Мимо', -30);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).not.toHaveURL(/lead=/);
  });
});
