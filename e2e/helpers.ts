import { expect, type Page } from '@playwright/test';

export const PASSWORD = 'e2e-test-pass';

const origin = 'http://localhost:8799';
const json = { 'Content-Type': 'application/json', Origin: origin };

/** Вход: сервер ставит cookie в контекст браузера, дальше страницы открываются как у Заура. */
export async function login(page: Page): Promise<void> {
  const res = await page.request.post('/api/login', {
    data: { password: PASSWORD },
    headers: json,
  });
  expect(res.ok()).toBeTruthy();
}

export interface ILeadSeed {
  name: string;
  phone?: string;
  stage?: string;
  city?: string;
  niche?: string;
  next?: string;
  nextDate?: string;
  nextActionType?: string;
  nextActionOwner?: string;
  links?: string[];
  amount?: string;
}

/** Лид через API v2. Все данные в тестах вымышленные. */
export async function createLead(page: Page, lead: ILeadSeed): Promise<string> {
  const res = await page.request.post('/api/v2/leads', { data: lead, headers: json });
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
  const res = await page.request.patch(`/api/v2/leads/${id}`, { data: body, headers: json });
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
