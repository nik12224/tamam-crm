import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FUNNEL } from '../domain/funnel';
import { createUser } from '../auth/store';
import { DATA_VERSION_TRIGGERS, ensureSchema, resetSchemaCache } from '../db/schema';
import { createD1Repositories } from '../repositories/d1';
import { recordDemoOpen } from '../repositories/d1/demoRepository';
import type { IRepositories } from '../repositories/types';
import { completeStep, createLead, patchLead } from '../services/leadService';
import { createTestDb } from './d1Shim';

const CTX = { now: 1_800_000_000_000, stamp: '18.12.2026 22:00', stages: DEFAULT_FUNNEL };
const PASS_HASH = 'pbkdf2$sha256$1$AAAA$AAAA';

let db: D1Database;
let a: { id: string; repos: IRepositories };
let b: { id: string; repos: IRepositories };

async function addPerson(login: string): Promise<{ id: string; repos: IRepositories }> {
  const u = await createUser(db, { login, passwordHash: PASS_HASH, mustChange: false }, CTX.now);
  if (!u) throw new Error('не создался');
  return { id: u.id, repos: createD1Repositories(db, u.id) };
}

const site = (id: string, leadId: string | null) => ({
  id,
  leadId,
  title: 'Демо',
  kind: 'demo' as const,
  url: 'https://example.com',
  city: '',
  niche: '',
  note: '',
  created: CTX.now,
  updated: CTX.now,
});

/** Выполняет действие и говорит, вырос ли счётчик у a и у b. */
async function grows(action: () => Promise<unknown>): Promise<{ a: boolean; b: boolean }> {
  const [a0, b0] = [await a.repos.changes.version(), await b.repos.changes.version()];
  await action();
  return {
    a: (await a.repos.changes.version()) > a0,
    b: (await b.repos.changes.version()) > b0,
  };
}

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  await ensureSchema(db);
  a = await addPerson('zaur');
  b = await addPerson('ivan');
});

describe('счётчик изменений для живого обновления', () => {
  it('у нового человека ноль', async () => {
    expect(await a.repos.changes.version()).toBe(0);
  });

  it('растёт при создании, правке, «Готово» и удалении лида, только у владельца', async () => {
    expect(
      await grows(() => a.repos.leads.create(createLead('a1', { name: 'Кофейня' }, CTX))),
    ).toEqual({
      a: true,
      b: false,
    });
    const own = (await a.repos.leads.get('a1'))!;
    expect(await grows(() => a.repos.leads.save([patchLead(own, { city: 'Баку' }, CTX)]))).toEqual({
      a: true,
      b: false,
    });
    const fresh = (await a.repos.leads.get('a1'))!;
    expect(
      await grows(() => a.repos.leads.save([completeStep(fresh, { result: 'Написал' }, CTX)])),
    ).toEqual({ a: true, b: false });
    expect(await grows(() => a.repos.leads.delete(['a1']))).toEqual({ a: true, b: false });
  });

  it('старый PUT с заменой истории тоже поднимает счётчик', async () => {
    expect(
      await grows(() =>
        a.repos.leads.upsertReplacingHistory(createLead('a1', { name: 'Импорт' }, CTX)),
      ),
    ).toEqual({ a: true, b: false });
  });

  it('чужие попытки записи не меняют счётчик владельца', async () => {
    await a.repos.leads.create(createLead('a1', { name: 'Кофейня' }, CTX));
    const own = (await a.repos.leads.get('a1'))!;
    const res = await grows(async () => {
      await b.repos.leads.save([patchLead(own, { name: 'Взломано' }, CTX)]);
      await b.repos.leads.delete(['a1']);
      await b.repos.leads.upsertReplacingHistory(createLead('a1', { name: 'Чужой' }, CTX));
    });
    expect(res.a).toBe(false);
  });

  it('растёт при записи сайта, касания и открытии демо', async () => {
    expect(await grows(() => a.repos.sites.upsert(site('s1', null)))).toEqual({
      a: true,
      b: false,
    });
    expect(await grows(() => a.repos.sites.delete('s1'))).toEqual({ a: true, b: false });
    expect(await grows(() => a.repos.touches.add(['a1'], CTX.now))).toEqual({ a: true, b: false });
    await a.repos.sites.upsert(site('s2', null));
    expect(
      await grows(() =>
        recordDemoOpen(db, { ownerId: a.id, siteId: 's2', leadId: null, url: '' }, CTX.now),
      ),
    ).toEqual({ a: true, b: false });
  });
});

describe('миграция совпадает со схемой сервера', () => {
  it('все триггеры из ensureSchema есть в миграции и в откате', async () => {
    // node:fs через переменную, как node:sqlite в d1Shim: в типах Worker модулей Node нет
    const moduleName = 'node:fs';
    const { readFileSync } = (await import(/* @vite-ignore */ moduleName)) as {
      readFileSync: (path: string, enc: 'utf8') => string;
    };
    const up = readFileSync('migrations/202612182200_data_versions.sql', 'utf8');
    const down = readFileSync('migrations/down/202612182200_data_versions.down.sql', 'utf8');
    const names = DATA_VERSION_TRIGGERS.map((t) => /TRIGGER IF NOT EXISTS (\w+)/.exec(t)![1]);
    const inUp = [...up.matchAll(/TRIGGER IF NOT EXISTS (\w+)/g)].map((m) => m[1]);
    expect(inUp.sort()).toEqual([...names].sort());
    for (const n of names) expect(down).toContain(`DROP TRIGGER IF EXISTS ${n};`);
  });
});
