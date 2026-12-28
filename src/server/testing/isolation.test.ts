import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FUNNEL } from '../domain/funnel';
import { hashPassword } from '../auth/password';
import {
  clearFailures,
  countUsers,
  createSession,
  createUser,
  deleteSession,
  deleteUserSessions,
  findSession,
  lockedFor,
  recordFailure,
} from '../auth/store';
import { AUTH } from '../config/auth';
import { MS_PER_DAY, MS_PER_MINUTE } from '../config/time';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { createD1Repositories } from '../repositories/d1';
import type { IRepositories } from '../repositories/types';
import { createLead, patchLead } from '../services/leadService';
import { createTestDb } from './d1Shim';

const CTX = { now: 1_800_000_000_000, stamp: '16.12.2026 10:00', stages: DEFAULT_FUNNEL };
const PASS_HASH = 'pbkdf2$sha256$1$AAAA$AAAA'; // для тестов хранилища хеш не проверяется

let db: D1Database;
let a: { id: string; repos: IRepositories };
let b: { id: string; repos: IRepositories };

async function addPerson(login: string): Promise<{ id: string; repos: IRepositories }> {
  const u = await createUser(db, { login, passwordHash: PASS_HASH, mustChange: false }, CTX.now);
  if (!u) throw new Error('не создался');
  return { id: u.id, repos: createD1Repositories(db, u.id) };
}

async function newLead(owner: { repos: IRepositories }, id: string, name: string) {
  await owner.repos.leads.create(createLead(id, { name }, CTX));
}

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  await ensureSchema(db);
  a = await addPerson('zaur');
  b = await addPerson('ivan');
});

describe('у каждого свои лиды', () => {
  it('новый человек видит пустую CRM, а свои лиды видит только владелец', async () => {
    await newLead(a, 'a1', 'Кофейня Зерно');
    await newLead(a, 'a2', 'Барбершоп Усач');
    expect((await a.repos.leads.list()).map((l) => l.id).sort()).toEqual(['a1', 'a2']);
    expect(await b.repos.leads.list()).toEqual([]);
    expect(await b.repos.leads.get('a1')).toBeNull();
    expect(await b.repos.leads.exists('a1')).toBe(false);
    expect(await b.repos.leads.getMany(['a1', 'a2'])).toEqual([]);
  });

  it('поиск не находит чужое', async () => {
    await newLead(a, 'a1', 'Кофейня Зерно');
    expect(await b.repos.leads.list({ q: 'Зерно' })).toEqual([]);
    expect(await a.repos.leads.list({ q: 'Зерно' })).toHaveLength(1);
  });

  it('история чужого лида не читается', async () => {
    await newLead(a, 'a1', 'Кофейня Зерно');
    expect(await a.repos.history.listByLead('a1')).toHaveLength(1);
    expect(await b.repos.history.listByLead('a1')).toEqual([]);
    expect((await b.repos.history.listAllGrouped()).size).toBe(0);
    expect((await a.repos.history.listAllGrouped()).get('a1')).toHaveLength(1);
  });

  it('чужого лида нельзя удалить', async () => {
    await newLead(a, 'a1', 'Кофейня Зерно');
    await b.repos.leads.delete(['a1']);
    expect(await a.repos.leads.exists('a1')).toBe(true);
    expect(await a.repos.history.listByLead('a1')).toHaveLength(1);
  });

  it('чужого лида нельзя перезаписать через save, ни полями, ни историей', async () => {
    await newLead(a, 'a1', 'Кофейня Зерно');
    const own = (await a.repos.leads.get('a1'))!;
    const hacked = patchLead(own, { name: 'Взломано' }, CTX, [
      { at: CTX.stamp, text: 'чужая запись' },
    ]);
    await b.repos.leads.save([hacked]);
    expect((await a.repos.leads.get('a1'))!.name).toBe('Кофейня Зерно');
    expect(await a.repos.history.listByLead('a1')).toHaveLength(1);
  });

  it('импорт с чужим id не затирает лида и историю владельца', async () => {
    await newLead(a, 'a1', 'Кофейня Зерно');
    expect(await b.repos.leads.takenByOther('a1')).toBe(true);
    expect(await a.repos.leads.takenByOther('a1')).toBe(false);
    const foreign = createLead('a1', { name: 'Чужой импорт' }, CTX);
    await b.repos.leads.upsertReplacingHistory(foreign);
    expect((await a.repos.leads.get('a1'))!.name).toBe('Кофейня Зерно');
    expect((await a.repos.history.listByLead('a1')).map((h) => h.text)).toEqual(['Лид создан']);
    expect(await b.repos.leads.list()).toEqual([]);
  });
});

describe('сайты', () => {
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

  it('сайты видит только владелец, чужой не удалить и не перезаписать', async () => {
    await a.repos.sites.upsert(site('s1', null));
    expect(await b.repos.sites.list()).toEqual([]);
    expect(await b.repos.sites.get('s1')).toBeNull();
    await b.repos.sites.delete('s1');
    expect(await a.repos.sites.get('s1')).not.toBeNull();
    await b.repos.sites.upsert({ ...site('s1', null), title: 'Взломано' });
    expect((await a.repos.sites.get('s1'))!.title).toBe('Демо');
    expect(await b.repos.sites.takenByOther('s1')).toBe(true);
  });

  it('сайт не привяжется к чужому лиду', async () => {
    await newLead(a, 'a1', 'Кофейня Зерно');
    await b.repos.sites.upsert(site('s2', 'a1'));
    expect((await b.repos.sites.get('s2'))!.leadId).toBeNull();
    await a.repos.sites.upsert(site('s3', 'a1'));
    expect((await a.repos.sites.get('s3'))!.leadId).toBe('a1');
  });

  it('удаление лида отвязывает только свои сайты', async () => {
    await newLead(a, 'a1', 'Кофейня Зерно');
    await a.repos.sites.upsert(site('s3', 'a1'));
    await a.repos.leads.delete(['a1']);
    expect((await a.repos.sites.get('s3'))!.leadId).toBeNull();
  });
});

describe('первый пользователь забирает лидов, созданных до логинов', () => {
  it('записи без владельца достаются самому первому, второму нет', async () => {
    resetSchemaCache();
    db = await createTestDb();
    await ensureSchema(db);
    const now = CTX.now;
    await db
      .prepare('INSERT INTO leads (id, name, created, updated) VALUES (?, ?, ?, ?)')
      .bind('old1', 'Старый лид', now, now)
      .run();
    await db
      .prepare('INSERT INTO sites (id, title, created, updated) VALUES (?, ?, ?, ?)')
      .bind('olds', 'Старый сайт', now, now)
      .run();
    const first = await addPerson('zaur');
    const second = await addPerson('ivan');
    expect(await countUsers(db)).toBe(2);
    expect((await first.repos.leads.list()).map((l) => l.id)).toEqual(['old1']);
    expect((await first.repos.sites.list()).map((s) => s.id)).toEqual(['olds']);
    expect(await second.repos.leads.list()).toEqual([]);
  });

  it('повторный логин не создаёт второго человека', async () => {
    const again = await createUser(
      db,
      { login: 'ZAUR', passwordHash: PASS_HASH, mustChange: false },
      CTX.now,
    );
    expect(again).toBeNull();
  });
});

describe('сессии', () => {
  it('живая сессия находится по токену, чужой токен нет', async () => {
    const token = await createSession(db, a.id, 'Chrome', CTX.now);
    const found = await findSession(db, token, CTX.now + 1000);
    expect(found?.user.login).toBe('zaur');
    expect(await findSession(db, token + 'x', CTX.now)).toBeNull();
    expect(await findSession(db, '', CTX.now)).toBeNull();
  });

  it('в базе лежит хеш токена, а не он сам', async () => {
    const token = await createSession(db, a.id, 'Chrome', CTX.now);
    const row = await db.prepare('SELECT id FROM sessions').first<{ id: string }>();
    expect(row!.id).not.toBe(token);
    expect(row!.id).toHaveLength(64);
  });

  it('умирает по простою и по сроку жизни', async () => {
    const t1 = await createSession(db, a.id, '', CTX.now);
    expect(await findSession(db, t1, CTX.now + AUTH.SESSION_IDLE_MS + 1)).toBeNull();
    const t2 = await createSession(db, a.id, '', CTX.now);
    let at = CTX.now;
    while (at + MS_PER_DAY < CTX.now + AUTH.SESSION_ABSOLUTE_MS) {
      at += MS_PER_DAY * 5;
      if (at >= CTX.now + AUTH.SESSION_ABSOLUTE_MS) break;
      expect(await findSession(db, t2, at)).not.toBeNull(); // каждые 5 дней заходит, простоя нет
    }
    expect(await findSession(db, t2, CTX.now + AUTH.SESSION_ABSOLUTE_MS + 1)).toBeNull();
  });

  it('отключённый человек сессию не получает', async () => {
    const token = await createSession(db, b.id, '', CTX.now);
    await db.prepare('UPDATE users SET disabled = 1 WHERE id = ?').bind(b.id).run();
    expect(await findSession(db, token, CTX.now)).toBeNull();
  });

  it('выход закрывает сессию, «выйти везде» закрывает все, у второго человека не трогает', async () => {
    const t1 = await createSession(db, a.id, 'телефон', CTX.now);
    const t2 = await createSession(db, a.id, 'ноутбук', CTX.now);
    const tb = await createSession(db, b.id, 'ноутбук', CTX.now);
    const s1 = (await findSession(db, t1, CTX.now))!;
    await deleteSession(db, s1.id);
    expect(await findSession(db, t1, CTX.now)).toBeNull();
    expect(await findSession(db, t2, CTX.now)).not.toBeNull();
    await deleteUserSessions(db, a.id);
    expect(await findSession(db, t2, CTX.now)).toBeNull();
    expect(await findSession(db, tb, CTX.now)).not.toBeNull();
  });

  it('смена пароля оставляет текущую сессию и закрывает остальные', async () => {
    const keep = await createSession(db, a.id, 'этот', CTX.now);
    const other = await createSession(db, a.id, 'другой', CTX.now);
    const keepId = (await findSession(db, keep, CTX.now))!.id;
    await deleteUserSessions(db, a.id, keepId);
    expect(await findSession(db, keep, CTX.now)).not.toBeNull();
    expect(await findSession(db, other, CTX.now)).toBeNull();
  });
});

describe('лимит попыток входа', () => {
  const keys = ['u:zaur', 'ip:1.2.3.4'];
  it('после пяти ошибок подряд вход блокируется, потом снимается', async () => {
    for (let i = 0; i < AUTH.MAX_FAILS - 1; i++) {
      await recordFailure(db, keys, CTX.now + i);
      expect(await lockedFor(db, keys, CTX.now + i)).toBe(0);
    }
    await recordFailure(db, keys, CTX.now + AUTH.MAX_FAILS);
    expect(await lockedFor(db, keys, CTX.now + AUTH.MAX_FAILS)).toBeGreaterThan(0);
    expect(await lockedFor(db, keys, CTX.now + AUTH.LOCK_MS + MS_PER_MINUTE)).toBe(0);
  });

  it('успешный вход сбрасывает счётчик', async () => {
    for (let i = 0; i < AUTH.MAX_FAILS; i++) await recordFailure(db, keys, CTX.now);
    await clearFailures(db, keys);
    expect(await lockedFor(db, keys, CTX.now)).toBe(0);
  });

  it('ошибки старше окна не копятся', async () => {
    for (let i = 0; i < AUTH.MAX_FAILS - 1; i++) await recordFailure(db, keys, CTX.now);
    await recordFailure(db, keys, CTX.now + AUTH.FAIL_WINDOW_MS + 1);
    expect(await lockedFor(db, keys, CTX.now + AUTH.FAIL_WINDOW_MS + 2)).toBe(0);
  });
});

describe('хеш пароля хранится не в открытом виде', () => {
  it('в таблице users лежит хеш, а не пароль', async () => {
    const hash = await hashPassword('Секретный-пароль-1', 1000);
    await createUser(db, { login: 'petr', passwordHash: hash, mustChange: true }, CTX.now);
    const row = await db
      .prepare('SELECT password_hash FROM users WHERE login = ?')
      .bind('petr')
      .first<{ password_hash: string }>();
    expect(row!.password_hash).not.toContain('Секретный');
    expect(row!.password_hash.startsWith('pbkdf2$sha256$1000$')).toBe(true);
  });
});
