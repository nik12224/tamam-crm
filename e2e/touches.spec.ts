import { expect, test } from '@playwright/test';
import { createLead, login, today, watchConsole } from './helpers';

const origin = 'http://localhost:8799';
const json = { 'Content-Type': 'application/json', Origin: origin };

test('счётчик касаний: «Готово» и перевод в «Написал» растут, повтор по лиду не считается', async ({
  page,
}, info) => {
  await login(page);
  const errors = watchConsole(page);
  const tag = info.project.name.startsWith('mobile') ? 'м' : 'д';
  await page.request.patch('/api/me/settings', { data: { touchGoal: 5 }, headers: json });

  const a = await createLead(page, {
    name: `Касание А ${tag}`,
    next: 'написать',
    nextDate: today(),
    nextActionType: 'message',
  });
  const b = await createLead(page, { name: `Касание Б ${tag}`, stage: 'new' });

  const count = async () => {
    await page.goto('/app/');
    const ring = page.getByRole('progressbar');
    await expect(ring).toBeVisible();
    return Number(await ring.getAttribute('aria-valuenow'));
  };
  const before = await count();

  // «Готово» на шаге «Написать» — касание
  const done = await page.request.post(`/api/v2/leads/${a}/complete-step`, {
    data: { result: 'написал' },
    headers: json,
  });
  expect(done.ok()).toBe(true);
  // перевод другого лида в «Написал» — касание
  const moved = await page.request.patch(`/api/v2/leads/${b}`, {
    data: { stage: 'wrote' },
    headers: json,
  });
  expect(moved.ok()).toBe(true);
  expect(await count()).toBe(before + 2);

  // тот же лид ещё раз: «Готово» на новом шаге в тот же день считается один раз
  await page.request.patch(`/api/v2/leads/${a}`, {
    data: { next: 'ещё', nextDate: today(), nextActionType: 'call' },
    headers: json,
  });
  await page.request.post(`/api/v2/leads/${a}/complete-step`, {
    data: { result: 'позвонил' },
    headers: json,
  });
  expect(await count()).toBe(before + 2);

  // подпись и норма
  await expect(page.getByText(/из 5/)).toBeVisible();
  expect(errors).toEqual([]);
  await page.request.patch('/api/me/settings', { data: { touchGoal: 20 }, headers: json });
});
