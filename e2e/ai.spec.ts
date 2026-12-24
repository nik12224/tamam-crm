import { expect, test } from '@playwright/test';
import { login, watchConsole } from './helpers';

test('нейросеть: подключение по шагам, работа по ключу, отключение', async ({
  page,
  request,
}, info) => {
  await login(page);
  const errors = watchConsole(page);
  await page.goto('/app/ai');
  await page.getByRole('button', { name: /^Claude/ }).click();
  // Claude по умолчанию подключается кнопкой «Разрешить»; ключ в ссылке остался запасным способом
  await page.getByText(/Не получилось\? Запасной способ: ссылка с ключом/).click();
  await page.getByRole('button', { name: 'Создать ссылку с ключом' }).click();
  await page.getByRole('button', { name: /^Помощник/ }).click();
  const name = `Тест Claude ${info.project.name}`;
  await page.getByLabel(/Как её назвать/).fill(name);
  await page.getByRole('button', { name: /Создать и показать инструкцию/ }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`«${name}» создана`) })).toBeVisible();
  await expect(page.locator('[data-ok]')).toContainText('Ждём первого обращения');

  // ключ лежит в запасном тексте для вставки
  await page.getByText(/Не получилось\? Запасной способ/).click();
  const prompt = (await page.locator('pre').first().textContent()) ?? '';
  const token = /tcrm_[0-9a-f]+/.exec(prompt)?.[0] ?? '';
  expect(token).not.toBe('');
  const auth = { Authorization: `Bearer ${token}` };

  // нейросеть ходит без cookie, только с ключом
  expect((await request.get('/api/ai/leads')).status()).toBe(401);
  const ping = await request.get('/api/ai/ping', { headers: auth });
  expect(ping.ok()).toBe(true);
  const made = await request.post('/api/ai/leads', {
    headers: auth,
    data: {
      name: `Тест Лид От ИИ ${info.project.name}`,
      phone: '+7 900 321-00-0' + (info.project.name.startsWith('mobile') ? '1' : '2'),
    },
  });
  expect(made.status()).toBe(201);
  const id = ((await made.json()) as { lead: { id: string } }).lead.id;
  expect(
    (
      await request.post(`/api/ai/leads/${id}/notes`, { headers: auth, data: { text: 'Звонил' } })
    ).status(),
  ).toBe(201);
  // «Помощник» правит данные, но шаг сам не ставит
  expect(
    (
      await request.post(`/api/ai/leads/${id}/next-step`, { headers: auth, data: { text: 'x' } })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.patch(`/api/ai/leads/${id}`, { headers: auth, data: { city: 'Баку' } })
    ).status(),
  ).toBe(200);
  // MCP той же ссылкой, что вставляют в Claude
  const rpc = await request.post(`/mcp/${token}`, {
    data: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
  });
  expect(
    ((await rpc.json()) as { result: { tools: unknown[] } }).result.tools.length,
  ).toBeGreaterThan(3);

  // в истории лида видно, кто писал
  await page.goto(`/app/leads?lead=${id}`);
  await expect(page.getByText(`Звонил (ИИ: ${name})`)).toBeVisible();

  // «Подключено» появляется после первого обращения, отключение сразу закрывает доступ
  await page.goto('/app/ai');
  const row = page
    .locator('div', { hasText: name })
    .filter({ has: page.getByRole('button', { name: 'Отключить' }) })
    .last();
  await expect(row).toContainText('Обращалась: только что');
  await row.getByRole('button', { name: 'Отключить' }).click();
  await row.getByRole('button', { name: 'Да, отключить' }).click();
  await expect(page.getByText('Нейросеть отключена')).toBeVisible();
  expect((await request.get('/api/ai/ping', { headers: auth })).status()).toBe(401);
  expect(errors).toEqual([]);
});
