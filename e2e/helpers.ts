import { execFileSync } from 'node:child_process';
import { expect, type Page } from '@playwright/test';

/** Секрет CRM_PASSWORD тестового сервера: нужен только для самого первого входа. */
export const BOOTSTRAP_PASSWORD = 'e2e-test-pass';
/** Основной тестовый человек и его постоянный пароль (после обязательной смены). */
export const TESTER = 'tester';
export const PASSWORD = 'e2e-tester-pass-1';

export const ORIGIN = 'http://localhost:8799';
/** Ключ из src/features/version/seen.ts: какую версию человек уже видел. */
const SEEN_VERSION_KEY = 'tamam-crm-seen-version';
const origin = ORIGIN;
const json = { 'Content-Type': 'application/json', Origin: origin };

/**
 * Вход тестового человека. Первый запуск на пустой базе: логин и CRM_PASSWORD создают первого
 * человека (если уже есть другие люди, тестового создаёт команда), сразу меняем пароль на
 * постоянный. Дальше обычный вход.
 */
/**
 * Вход тестового человека. Уведомления помощника по умолчанию выключаем, иначе всплывающее
 * окно сверху справа перекрывает шапку и мешает кликам. Сценарий уведомлений включает их сам.
 */
export async function login(
  page: Page,
  opts: { notify?: boolean; onboarding?: 'new' | 'done' } = {},
): Promise<void> {
  await loginRaw(page);
  // Окно «Что нового» после обновления закрывает экран: в проверках считаем, что версию уже видели.
  await page.addInitScript((key) => localStorage.setItem(key, '999.0.0'), SEEN_VERSION_KEY);
  // мастер первого входа и экскурсия по умолчанию пройдены: иначе окно закрывает экран
  const done = (opts.onboarding ?? 'done') === 'done';
  const res = await page.request.patch('/api/me/settings', {
    data: {
      notify: opts.notify ?? false,
      profile: { onboarding: done ? 'done' : 'new', tour: done },
    },
    headers: json,
  });
  expect(res.ok()).toBeTruthy();
}

async function loginRaw(page: Page): Promise<void> {
  const normal = await page.request.post('/api/login', {
    data: { login: TESTER, password: PASSWORD },
    headers: json,
  });
  if (normal.ok()) return;
  const bootstrap = () =>
    page.request.post('/api/login', {
      data: { login: TESTER, password: BOOTSTRAP_PASSWORD },
      headers: json,
    });
  let first = await bootstrap();
  if (!first.ok()) {
    // Таблица людей уже не пуста (другой сценарий успел создать своих): создаём тестового командой.
    addUser(TESTER, BOOTSTRAP_PASSWORD);
    first = await bootstrap();
  }
  expect(first.ok()).toBeTruthy();
  const changed = await page.request.post('/api/me/password', {
    data: { current: BOOTSTRAP_PASSWORD, next: PASSWORD },
    headers: json,
  });
  expect(changed.ok()).toBeTruthy();
}

/** Второй и следующие люди: создаются командой, как у владельца (`npm run user:add`). */
export function addUser(loginName: string, password: string): void {
  execFileSync(
    'node',
    [
      'scripts/user.mjs',
      'add',
      loginName,
      '--local',
      '--persist-to',
      '.wrangler/e2e',
      '--password',
      password,
    ],
    { stdio: 'pipe' },
  );
}

export interface ILeadSeed {
  name: string;
  phone?: string;
  stage?: string;
  city?: string;
  niche?: string;
  next?: string;
  nextDate?: string;
  nextTime?: string;
  nextActionType?: string;
  nextActionOwner?: string;
  links?: string[];
  amount?: string;
}

/** Лид через API v2. Все данные в тестах вымышленные. */
export async function createLead(page: Page, lead: ILeadSeed): Promise<string> {
  const res = await page.request.post('/api/v2/leads', {
    data: { ...lead, allowDuplicate: true },
    headers: json,
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { lead: { id: string } }).lead.id;
}

export interface ILeadView {
  id: string;
  name: string;
  stage: string;
  phone: string;
  phones: { main: string; wa: string };
  extra: Record<string, unknown>;
  next: string;
  nextActionOwner: string;
  nextActionType: string;
}

export async function getLead(page: Page, id: string): Promise<ILeadView> {
  const res = await page.request.get(`/api/v2/leads/${id}`);
  return ((await res.json()) as { lead: ILeadView }).lead;
}

export async function history(page: Page, id: string): Promise<string[]> {
  const res = await page.request.get(`/api/v2/leads/${id}/history`);
  return ((await res.json()) as { items: { text: string }[] }).items.map((h) => h.text);
}

export async function patchLead(page: Page, id: string, body: object): Promise<void> {
  const res = await page.request.patch(`/api/v2/leads/${id}`, {
    data: { ...body, allowDuplicate: true },
    headers: json,
  });
  expect(res.ok()).toBeTruthy();
}

/** Сегодняшняя дата по местному времени, как её считает CRM. */
export function today(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Ошибки консоли и необработанные исключения за время теста. */
export function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}
