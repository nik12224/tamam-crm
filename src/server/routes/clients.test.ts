import { beforeEach, describe, expect, it } from 'vitest';
import { createSession, createUser } from '../auth/store';
import { AUTH } from '../config/auth';
import { resetSchemaCache } from '../db/schema';
import type { TLeadDto } from '../domain/leadDto';
import type { IProject } from '../domain/project';
import app from '../index';
import { createTestDb } from '../testing/d1Shim';

const BASE = 'https://crm.test';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const BECAME = 'Первая оплата получена: теперь это клиент';
const BACK = 'Отметка об оплате снята: снова ждём оплату';

let db: D1Database;
let env: Record<string, unknown>;
let cookie: string;

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await app.request(
    `${BASE}/api/v2${path}`,
    {
      method,
      headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  );
  expect(res.status, await res.clone().text()).toBeLessThan(300);
  return (await res.json()) as T;
}
const newLead = async (over: object = {}) =>
  (await call<{ lead: TLeadDto }>('POST', '/leads', { name: 'Зерно', stage: 'offer', ...over }))
    .lead.id;
const newProject = async (leadId: string | null, over: object = {}) =>
  (
    await call<{ project: IProject }>('POST', '/projects', {
      name: 'Бот',
      template: 'bot',
      total: 25_000,
      startAt: 1,
      leadId,
      ...over,
    })
  ).project;
/** Лид из списка: так его видят «Воронка», «Все лиды» и «Сегодня». */
const seen = async (id: string) => {
  const { items } = await call<{ items: TLeadDto[] }>('GET', '/leads');
  const { stage, client } = items.find((l) => l.id === id)!;
  return { stage, client };
};
const notes = async (id: string) =>
  (await call<{ items: { text: string }[] }>('GET', `/leads/${id}/history`)).items.map(
    (h) => h.text,
  );
const pay = (x: { id: string }, paid: boolean) => call('PATCH', `/payments/${x.id}`, { paid });

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  env = { DB: db, CRM_PASSWORD: 'x', ASSETS: { fetch: async () => new Response('page') } };
  await app.request(`${BASE}/api/version`, {}, env);
  const u = await createUser(db, { login: 'zaur', passwordHash: HASH, mustChange: false }, 1);
  cookie = `${AUTH.COOKIE}=${await createSession(db, u!.id, 'test', Date.now())}`;
});

describe('лид становится клиентом', () => {
  it('после первой полученной оплаты, с любой стадии, и один раз', async () => {
    const id = await newLead();
    const p = await newProject(id);
    expect(await seen(id)).toEqual({ stage: 'offer', client: false });

    await pay(p.payments[0]!, true);
    expect(await seen(id)).toEqual({ stage: 'paid', client: true });
    expect((await call<{ lead: TLeadDto }>('GET', `/leads/${id}`)).lead.client).toBe(true);
    expect(await notes(id)).toEqual(
      expect.arrayContaining(['Стадия: Предложение → Ждём оплату', BECAME]),
    );
    // остаток и повторное нажатие лида больше не трогают
    await pay(p.payments[0]!, true);
    await pay(p.payments[1]!, true);
    expect((await notes(id)).filter((t) => t === BECAME)).toHaveLength(1);
  });

  it('стадия «Ждём оплату» без денег ещё не клиент', async () => {
    const id = await newLead({ stage: 'paid' });
    expect(await seen(id)).toEqual({ stage: 'paid', client: false });
    await newProject(id);
    expect(await seen(id)).toEqual({ stage: 'paid', client: false });
  });

  it('снятая отметка и удалённая оплата возвращают в «Ждём оплату»', async () => {
    const id = await newLead();
    const p = await newProject(id);
    await pay(p.payments[0]!, true);
    await pay(p.payments[0]!, false);
    expect(await seen(id)).toEqual({ stage: 'paid', client: false });
    expect(await notes(id)).toContain(BACK);

    await pay(p.payments[0]!, true);
    await call('DELETE', `/payments/${p.payments[0]!.id}`);
    expect((await seen(id)).client).toBe(false);
  });

  it('проект сразу с деньгами, новая оплата и привязка к лиду тоже считаются', async () => {
    const first = await newLead();
    await newProject(first, { firstPaid: true });
    expect((await seen(first)).client).toBe(true);

    const second = await newLead();
    const empty = await newProject(second, { total: 0 });
    await call('POST', `/projects/${empty.id}/payments`, { title: 'Всё', amount: 5, paid: true });
    expect((await seen(second)).client).toBe(true);

    const third = await newLead();
    const loose = await newProject(null, { firstPaid: true });
    await call('PATCH', `/projects/${loose.id}`, { leadId: third });
    expect(await seen(third)).toEqual({ stage: 'paid', client: true });
  });

  it('второй заказ: клиента можно вернуть в воронку, новый проект снова ждёт оплату', async () => {
    const id = await newLead();
    const old = await newProject(id, { firstPaid: true });
    await call('PATCH', `/leads/${id}`, { stage: 'offer' });
    expect(await seen(id)).toEqual({ stage: 'offer', client: false });
    // остаток по старому заказу новый разговор не закрывает
    await pay(old.payments[1]!, true);
    expect(await seen(id)).toEqual({ stage: 'offer', client: false });

    await db.prepare('UPDATE projects SET created = 1 WHERE id = ?').bind(old.id).run();
    const next = await newProject(id);
    await call('PATCH', `/leads/${id}`, { stage: 'paid' });
    expect(await seen(id)).toEqual({ stage: 'paid', client: false });
    await pay(next.payments[0]!, true);
    expect((await seen(id)).client).toBe(true);
  });

  it('проект удалили: лид снова в воронке, шаг клиента не теряется', async () => {
    const id = await newLead({ next: 'Спросить логотип', nextDate: '2026-12-28' });
    const p = await newProject(id, { firstPaid: true });
    const { items } = await call<{ items: TLeadDto[] }>('GET', '/leads');
    expect(items[0]).toMatchObject({ client: true, next: 'Спросить логотип' });
    expect(items[0]).not.toHaveProperty('projectPaid');
    await call('DELETE', `/projects/${p.id}`);
    expect(await seen(id)).toEqual({ stage: 'paid', client: false });
  });
});
