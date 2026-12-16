import { beforeEach, describe, expect, it } from 'vitest';
import { createUser, getUserSettings, saveUserSettings } from '../auth/store';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { DEFAULT_SETTINGS } from '../domain/userSettings';
import { settingsPatchSchema } from '../validation/auth';
import { createTestDb } from '../testing/d1Shim';

let db: D1Database;
let id: string;
let other: string;

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  await ensureSchema(db);
  const hash = 'pbkdf2$sha256$1$AAAA$AAAA';
  id = (await createUser(db, { login: 'zaur', passwordHash: hash, mustChange: false }, 1))!.id;
  other = (await createUser(db, { login: 'ivan', passwordHash: hash, mustChange: false }, 1))!.id;
});

describe('настройки человека', () => {
  it('по умолчанию, потом сохраняются только у своего человека', async () => {
    expect(await getUserSettings(db, id)).toEqual(DEFAULT_SETTINGS);
    await saveUserSettings(db, id, {
      ...DEFAULT_SETTINGS,
      assistantName: 'Ася',
      digestTime: '08:15',
    });
    expect((await getUserSettings(db, id)).assistantName).toBe('Ася');
    expect(await getUserSettings(db, other)).toEqual(DEFAULT_SETTINGS);
  });
  it('проверка: частичные поля можно, пустое и лишнее нельзя', () => {
    expect(settingsPatchSchema.safeParse({ notify: false }).success).toBe(true);
    expect(settingsPatchSchema.safeParse({}).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ digestTime: '9:00' }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ assistantName: '' }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ hack: 1 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ brandName: 'Моя студия' }).success).toBe(true);
    expect(settingsPatchSchema.safeParse({ brandLogo: '' }).success).toBe(true);
    expect(settingsPatchSchema.safeParse({ brandLogo: 'data:image/png;base64,AAAA' }).success).toBe(
      true,
    );
    expect(
      settingsPatchSchema.safeParse({ brandLogo: 'data:image/svg+xml;base64,AAAA' }).success,
    ).toBe(false);
    expect(settingsPatchSchema.safeParse({ brandLogo: '<script>' }).success).toBe(false);
  });
});
