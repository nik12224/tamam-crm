import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FUNNEL } from '../domain/funnel';
import { createUser } from '../auth/store';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { createD1Repositories } from '../repositories/d1';
import type { IRepositories } from '../repositories/types';
import { createTestDb } from '../testing/d1Shim';
import { assertNoDuplicate } from './duplicates';
import { createLead } from './leadService';

const CTX = { now: 1_800_000_000_000, stamp: '16.12.2026 10:00', stages: DEFAULT_FUNNEL };
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';

let a: IRepositories;
let b: IRepositories;

async function person(db: D1Database, login: string): Promise<IRepositories> {
  const u = await createUser(db, { login, passwordHash: HASH, mustChange: false }, CTX.now);
  if (!u) throw new Error('не создался');
  return createD1Repositories(db, u.id);
}

beforeEach(async () => {
  resetSchemaCache();
  const db = await createTestDb();
  await ensureSchema(db);
  a = await person(db, 'zaur');
  b = await person(db, 'ivan');
  await a.leads.create(createLead('a1', { name: 'Зерно', phone: '+7 900 000-00-12' }, CTX));
});

describe('assertNoDuplicate', () => {
  it('тот же номер в другом написании: 409 со ссылкой на лида', async () => {
    const next = createLead('x', { name: 'Новый', phone: '8 (900) 000-00-12' }, CTX).record;
    await expect(assertNoDuplicate(a.leads, next)).rejects.toMatchObject({
      status: 409,
      code: 'duplicate',
      details: { lead: { id: 'a1', name: 'Зерно' } },
    });
  });
  it('«всё равно» пропускает', async () => {
    const next = createLead('x', { name: 'Новый', phone: '89000000012' }, CTX).record;
    await expect(assertNoDuplicate(a.leads, next, { allow: true })).resolves.toBeUndefined();
  });
  it('чужие лиды не считаются', async () => {
    const next = createLead('x', { name: 'Новый', phone: '89000000012' }, CTX).record;
    await expect(assertNoDuplicate(b.leads, next)).resolves.toBeUndefined();
  });
  it('другой номер и пустой номер проходят', async () => {
    const other = createLead('x', { name: 'Н', phone: '+7 911 111-11-11' }, CTX).record;
    const empty = createLead('y', { name: 'Н' }, CTX).record;
    await expect(assertNoDuplicate(a.leads, other)).resolves.toBeUndefined();
    await expect(assertNoDuplicate(a.leads, empty)).resolves.toBeUndefined();
  });
  it('правка того же лида без смены номера не срабатывает, смена на чужой номер срабатывает', async () => {
    const own = (await a.leads.get('a1'))!;
    await a.leads.create(createLead('a2', { name: 'Усач', phone: '+7 922 222-22-22' }, CTX));
    const two = (await a.leads.get('a2'))!;
    await expect(assertNoDuplicate(a.leads, own, { current: own })).resolves.toBeUndefined();
    await expect(
      assertNoDuplicate(a.leads, { ...two, phone: '9000000012' }, { current: two }),
    ).rejects.toMatchObject({ code: 'duplicate' });
  });
});
