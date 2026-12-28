import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FUNNEL } from '../domain/funnel';
import { createHelper, findHelper, isOnline, listHelpers, revokeHelper } from '../auth/helperStore';
import { createUser, getUserSettings } from '../auth/store';
import { ADVICE } from '../config/advice';
import { ADVICE_TRIGGERS, ensureSchema, resetSchemaCache } from '../db/schema';
import { createD1Repositories } from '../repositories/d1';
import type { IRepositories } from '../repositories/types';
import { createTestDb } from '../testing/d1Shim';
import { buildAdvicePrompt, cleanAdvice, requestAdvice } from './advice';
import { createLead } from './leadService';

const NOW = 1_800_000_000_000;
const CTX = { now: NOW, stamp: '18.12.2026 23:00', stages: DEFAULT_FUNNEL };
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';

let db: D1Database;
let a: { id: string; repos: IRepositories };
let b: { id: string; repos: IRepositories };

async function person(login: string) {
  const u = await createUser(db, { login, passwordHash: HASH, mustChange: false }, NOW);
  return { id: u!.id, repos: createD1Repositories(db, u!.id) };
}

const ask = (who: { id: string; repos: IRepositories }, leadId: string, now = NOW) =>
  requestAdvice({ db, repos: who.repos, ownerId: who.id, leadId, now, tz: 'UTC' });

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  await ensureSchema(db);
  a = await person('zaur');
  b = await person('ivan');
  await a.repos.leads.create(
    createLead('l1', { name: 'Кофейня Зерно', phone: '+79001112233', city: 'Баку' }, CTX),
  );
});

describe('очередь совета', () => {
  it('двойное нажатие даёт одно задание, помощник забирает его один раз', async () => {
    const first = await ask(a, 'l1');
    const second = await ask(a, 'l1', NOW + 1);
    expect(second.id).toBe(first.id);
    const task = await a.repos.advice.claimNext(NOW + 2);
    expect(task?.id).toBe(first.id);
    expect(task?.prompt).toContain('Кофейня Зерно');
    expect(await a.repos.advice.claimNext(NOW + 3)).toBeNull();
    expect((await a.repos.advice.latest('l1'))?.status).toBe('thinking');
  });

  it('ответ сохраняется, текст задания стирается, можно просить новый', async () => {
    const first = await ask(a, 'l1');
    await a.repos.advice.claimNext(NOW);
    expect(await a.repos.advice.finish(first.id, 'Ситуация: всё хорошо', NOW + 5)).toBe(true);
    expect(await a.repos.advice.finish(first.id, 'ещё раз', NOW + 6)).toBe(false);
    const done = await a.repos.advice.latest('l1');
    expect(done).toMatchObject({ status: 'done', result: 'Ситуация: всё хорошо', done: NOW + 5 });
    const row = await db
      .prepare('SELECT prompt FROM advice_requests WHERE id = ?')
      .bind(first.id)
      .first<{ prompt: string }>();
    expect(row?.prompt).toBe('');
    const again = await ask(a, 'l1', NOW + 10);
    expect(again.id).not.toBe(first.id);
  });

  it('зависшее задание через 3 минуты становится ошибкой', async () => {
    await ask(a, 'l1');
    await a.repos.advice.claimNext(NOW);
    expect(await a.repos.advice.claimNext(NOW + ADVICE.THINK_TIMEOUT_MS + 1)).toBeNull();
    const latest = await a.repos.advice.latest('l1');
    expect(latest?.status).toBe('error');
    expect(latest?.error).toContain('3 минуты');
  });

  it('чужое задание не видно, не забирается и не закрывается', async () => {
    const mine = await ask(a, 'l1');
    await expect(ask(b, 'l1')).rejects.toMatchObject({ code: 'not_found' });
    expect(await b.repos.advice.latest('l1')).toBeNull();
    expect(await b.repos.advice.claimNext(NOW)).toBeNull();
    await a.repos.advice.claimNext(NOW);
    expect(await b.repos.advice.finish(mine.id, 'взлом', NOW)).toBe(false);
    expect(await b.repos.advice.fail(mine.id, 'взлом', NOW)).toBe(false);
    expect((await a.repos.advice.latest('l1'))?.status).toBe('thinking');
  });

  it('совет поднимает счётчик живого обновления', async () => {
    const v0 = await a.repos.changes.version();
    await ask(a, 'l1');
    expect(await a.repos.changes.version()).toBeGreaterThan(v0);
  });
});

describe('задание для нейросети', () => {
  it('правила на месте, телефона нет, данные лида отделены', async () => {
    const lead = (await a.repos.leads.get('l1'))!;
    const text = buildAdvicePrompt({
      lead: { ...lead, pains: 'Мало заказов', last: 'Скиньте цены' },
      history: await a.repos.history.listByLead('l1'),
      settings: await getUserSettings(db, a.id),
      funnel: DEFAULT_FUNNEL,
      now: NOW,
      tz: 'UTC',
    });
    expect(text).toContain('Вероятная боль:');
    expect(text).toContain('Не пиши готовый текст сообщения лиду');
    expect(text).toContain('Боли: Мало заказов');
    expect(text).toContain('Лид создан');
    expect(text).not.toContain('9001112233');
    expect(text.split('=== ДАННЫЕ ЛИДА ===')).toHaveLength(3);
  });

  it('ответ чистится от длинных тире и разметки', () => {
    expect(cleanAdvice('## Ситуация:\n**Клиент** думает — ждёт цену\n\n\n\nВсё')).toBe(
      'Ситуация:\nКлиент думает, ждёт цену\n\nВсё',
    );
    expect(cleanAdvice('a'.repeat(ADVICE.RESULT_MAX + 10))).toHaveLength(ADVICE.RESULT_MAX);
  });
});

describe('ключ помощника', () => {
  it('работает до отключения, чужой не отключить, онлайн по свежему пульсу', async () => {
    const { token, helper } = await createHelper(db, a.id, 'Ноутбук', NOW);
    expect(token.startsWith(ADVICE.TOKEN_PREFIX)).toBe(true);
    expect((await findHelper(db, token))?.ownerId).toBe(a.id);
    expect(await findHelper(db, 'thlp_wrong')).toBeNull();
    expect(await findHelper(db, 'tcrm_' + token)).toBeNull();
    expect(isOnline(helper, NOW)).toBe(false);
    expect(isOnline({ ...helper, lastSeen: NOW }, NOW + ADVICE.ONLINE_MS)).toBe(true);
    expect(isOnline({ ...helper, lastSeen: NOW }, NOW + ADVICE.ONLINE_MS + 1)).toBe(false);
    expect(await revokeHelper(db, b.id, helper.id)).toBe(false);
    expect(await revokeHelper(db, a.id, helper.id)).toBe(true);
    expect(await findHelper(db, token)).toBeNull();
    expect(await listHelpers(db, a.id)).toEqual([]);
  });
});

describe('миграция совета совпадает со схемой', () => {
  it('триггеры из ensureSchema есть в миграции и откате', async () => {
    const moduleName = 'node:fs';
    const { readFileSync } = (await import(/* @vite-ignore */ moduleName)) as {
      readFileSync: (path: string, enc: 'utf8') => string;
    };
    const up = readFileSync('migrations/202612182300_advice.sql', 'utf8');
    const down = readFileSync('migrations/down/202612182300_advice.down.sql', 'utf8');
    for (const t of ADVICE_TRIGGERS) {
      const name = /TRIGGER IF NOT EXISTS (\w+)/.exec(t)![1]!;
      expect(up).toContain(`TRIGGER IF NOT EXISTS ${name}`);
      expect(down).toContain(`DROP TRIGGER IF EXISTS ${name};`);
    }
  });
});
