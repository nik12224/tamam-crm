import { beforeEach, describe, expect, it } from 'vitest';
import { MS_PER_DAY } from '../config/time';
import { createUser } from '../auth/store';
import { emptyLead, type TLeadRecord } from '../domain/lead';
import { createD1Repositories } from '../repositories/d1';
import { TOUCH_KEEP_DAYS } from '../repositories/d1/touchRepository';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { createTestDb } from '../testing/d1Shim';
import { touchedLeadIds } from './touches';

const lead = (id: string, over: Partial<TLeadRecord> = {}): TLeadRecord => ({
  ...emptyLead(id, 1),
  ...over,
});

describe('что считается касанием', () => {
  it('выполненный шаг: написать, позвонить, дожать да; демо и встреча нет', () => {
    const l = lead('a');
    const done = (t: 'message' | 'call' | 'followup' | 'demo' | 'meeting') =>
      touchedLeadIds([{ before: l, after: l, doneStepType: t }]);
    expect(done('message')).toEqual(['a']);
    expect(done('call')).toEqual(['a']);
    expect(done('followup')).toEqual(['a']);
    expect(done('demo')).toEqual([]);
    expect(done('meeting')).toEqual([]);
  });

  it('перевод в «Написал» из другой стадии считается, повторный или старый ключ нет', () => {
    const before = lead('a', { stage: 'new' });
    expect(touchedLeadIds([{ before, after: { ...before, stage: 'wrote' } }])).toEqual(['a']);
    const wrote = lead('b', { stage: 'wrote' });
    expect(touchedLeadIds([{ before: wrote, after: { ...wrote } }])).toEqual([]);
    // sms4 в новой воронке тоже «Написал»: переход sms4 → wrote касанием не считается
    const old = lead('c', { stage: 'sms4' });
    expect(touchedLeadIds([{ before: old, after: { ...old, stage: 'wrote' } }])).toEqual([]);
  });

  it('один лид даёт одно касание, даже если шаг и перевод случились вместе', () => {
    const before = lead('a', { stage: 'new' });
    const after = { ...before, stage: 'wrote' as const };
    expect(touchedLeadIds([{ before, after, doneStepType: 'message' }])).toEqual(['a']);
  });
});

describe('хранилище касаний', () => {
  let db: D1Database;
  let a: string;
  let b: string;
  const NOW = 1_800_000_000_000;

  beforeEach(async () => {
    resetSchemaCache();
    db = await createTestDb();
    await ensureSchema(db);
    const h = 'pbkdf2$sha256$1$AAAA$AAAA';
    a = (await createUser(db, { login: 'zaur', passwordHash: h, mustChange: false }, 1))!.id;
    b = (await createUser(db, { login: 'ivan', passwordHash: h, mustChange: false }, 1))!.id;
  });

  it('видит только свои касания и только с нужного момента', async () => {
    const ra = createD1Repositories(db, a);
    const rb = createD1Repositories(db, b);
    await ra.touches.add(['x', 'y'], NOW);
    await ra.touches.add(['z'], NOW + 10);
    await rb.touches.add(['q'], NOW);
    expect((await ra.touches.since(NOW + 5)).map((t) => t.leadId)).toEqual(['z']);
    expect((await ra.touches.since(0)).map((t) => t.leadId)).toEqual(['x', 'y', 'z']);
    expect((await rb.touches.since(0)).map((t) => t.leadId)).toEqual(['q']);
  });

  it('старые касания чистятся при следующей записи', async () => {
    const r = createD1Repositories(db, a);
    await r.touches.add(['old'], NOW);
    await r.touches.add(['new'], NOW + (TOUCH_KEEP_DAYS + 1) * MS_PER_DAY);
    expect((await r.touches.since(0)).map((t) => t.leadId)).toEqual(['new']);
  });
});
