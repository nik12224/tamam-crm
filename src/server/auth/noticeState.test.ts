import { beforeEach, describe, expect, it } from 'vitest';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { MS_PER_DAY } from '../config/time';
import { noticeMarkSchema } from '../validation/auth';
import { createTestDb } from '../testing/d1Shim';
import { listNoticeState, markNotices, NOTICE_KEEP_DAYS } from './noticeState';
import { createUser } from './store';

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

describe('отметки уведомлений', () => {
  it('флаги только поднимаются и не смешиваются между людьми', async () => {
    await markNotices(db, a, ['digest:2026-12-16'], { popped: true }, NOW);
    await markNotices(db, a, ['digest:2026-12-16', 'step:1'], { read: true }, NOW + 1);
    await markNotices(db, a, ['digest:2026-12-16'], { popped: true }, NOW + 2);
    const mine = Object.fromEntries((await listNoticeState(db, a)).map((m) => [m.id, m]));
    expect(mine['digest:2026-12-16']).toMatchObject({ read: true, popped: true });
    expect(mine['step:1']).toMatchObject({ read: true, popped: false });
    expect(await listNoticeState(db, b)).toEqual([]);
  });

  it('старые строки чистятся при следующей записи', async () => {
    await markNotices(db, a, ['old'], { read: true }, NOW);
    await markNotices(db, a, ['new'], { read: true }, NOW + (NOTICE_KEEP_DAYS + 1) * MS_PER_DAY);
    expect((await listNoticeState(db, a)).map((m) => m.id)).toEqual(['new']);
  });

  it('проверка тела запроса', () => {
    expect(noticeMarkSchema.safeParse({ ids: ['a'], read: true }).success).toBe(true);
    expect(noticeMarkSchema.safeParse({ ids: ['a'] }).success).toBe(false);
    expect(noticeMarkSchema.safeParse({ ids: [], read: true }).success).toBe(false);
    expect(noticeMarkSchema.safeParse({ ids: ['a'], read: true, x: 1 }).success).toBe(false);
  });
});
