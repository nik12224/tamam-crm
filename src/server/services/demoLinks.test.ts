import { beforeEach, describe, expect, it } from 'vitest';
import { createUser } from '../auth/store';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { emptyLead } from '../domain/lead';
import { DEMO_SLUG_RE, isBotAgent, pickFreeSlug, slugify } from '../domain/demoSlug';
import { createD1Repositories } from '../repositories/d1';
import { DEMO_DEDUP_MIN, recordDemoOpen, resolveDemoLink } from '../repositories/d1/demoRepository';
import { createTestDb } from '../testing/d1Shim';
import { MS_PER_MINUTE } from '../config/time';
import { demoLinkPatchSchema } from '../validation/demo';
import { changeDemoSlug, ensureDemoLink } from './demoLinks';

describe('слово в ссылке', () => {
  it('имя превращается в латиницу', () => {
    expect(slugify('Кофейня Зерно')).toBe('kofeynya-zerno');
    expect(slugify('  Ёлки & Палки №5 ')).toBe('elki-palki-5');
    expect(slugify('!!!')).toBe('');
    expect(slugify('Очень длинное название кофейни у самого вокзала').length).toBeLessThanOrEqual(
      24,
    );
  });

  it('свободное слово подбирается по очереди', async () => {
    const used = new Set(['zerno', 'zerno-2']);
    expect(await pickFreeSlug('zerno', async (s) => used.has(s))).toBe('zerno-3');
    expect(await pickFreeSlug('', async () => false)).toBe('demo');
    expect(await pickFreeSlug('ab', async () => false)).toBe('ab-demo');
  });

  it('правила слова и роботы', () => {
    expect(DEMO_SLUG_RE.test('zerno')).toBe(true);
    expect(DEMO_SLUG_RE.test('a-b-c')).toBe(true);
    expect(DEMO_SLUG_RE.test('-zerno')).toBe(false);
    expect(DEMO_SLUG_RE.test('ab')).toBe(false);
    expect(DEMO_SLUG_RE.test('зерно')).toBe(false);
    expect(demoLinkPatchSchema.safeParse({ slug: 'Zerno' }).data).toEqual({ slug: 'zerno' });
    expect(demoLinkPatchSchema.safeParse({ slug: 'a/b' }).success).toBe(false);
    expect(isBotAgent('WhatsApp/2.23.20 A')).toBe(true);
    expect(isBotAgent('TelegramBot (like TwitterBot)')).toBe(true);
    expect(isBotAgent('facebookexternalhit/1.1')).toBe(true);
    expect(isBotAgent(undefined)).toBe(true);
    expect(isBotAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1')).toBe(false);
  });
});

describe('ссылки и открытия', () => {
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

  const site = async (owner: string, title: string, url: string, leadId: string | null = null) => {
    const repos = createD1Repositories(db, owner);
    const id = crypto.randomUUID();
    await repos.sites.upsert({
      id,
      leadId,
      title,
      kind: 'demo',
      url,
      city: '',
      niche: '',
      note: '',
      created: NOW,
      updated: NOW,
    });
    return { id, repos };
  };

  it('ссылка создаётся один раз, слова не повторяются между людьми', async () => {
    const s1 = await site(a, 'Кофейня Зерно', 'https://demo.test/zerno');
    const s2 = await site(b, 'Кофейня Зерно', 'https://demo.test/zerno2');
    const w1 = await ensureDemoLink(s1.repos, s1.id, NOW);
    expect(w1).toBe('kofeynya-zerno');
    expect(await ensureDemoLink(s1.repos, s1.id, NOW + 1)).toBe(w1);
    expect(await ensureDemoLink(s2.repos, s2.id, NOW)).toBe('kofeynya-zerno-2');
  });

  it('слово меняется, занятое не отдаётся, чужой сайт недоступен', async () => {
    const s1 = await site(a, 'Первое', 'https://demo.test/1');
    const s2 = await site(a, 'Второе', 'https://demo.test/2');
    await ensureDemoLink(s1.repos, s1.id, NOW);
    await ensureDemoLink(s2.repos, s2.id, NOW);
    await changeDemoSlug(s1.repos, s1.id, 'moe-demo');
    expect(await s1.repos.demo.getSlug(s1.id)).toBe('moe-demo');
    await expect(changeDemoSlug(s2.repos, s2.id, 'moe-demo')).rejects.toMatchObject({
      code: 'slug_taken',
    });
    const other = createD1Repositories(db, b);
    await expect(ensureDemoLink(other, s1.id, NOW)).rejects.toMatchObject({ code: 'not_found' });
    expect(await other.demo.getSlug(s1.id)).toBeNull();
  });

  it('открытие записывается один раз за несколько минут и видно только владельцу', async () => {
    const lead = emptyLead('lead-1', NOW);
    lead.name = 'Кофейня Зерно';
    await createD1Repositories(db, a).leads.create({ record: lead, history: [] });
    const s1 = await site(a, 'Первое', 'https://demo.test/1', 'lead-1');
    const slug = await ensureDemoLink(s1.repos, s1.id, NOW);
    const demo = await resolveDemoLink(db, slug);
    expect(demo).toMatchObject({
      ownerId: a,
      siteId: s1.id,
      leadId: 'lead-1',
      url: 'https://demo.test/1',
    });
    await recordDemoOpen(db, demo!, NOW);
    await recordDemoOpen(db, demo!, NOW + MS_PER_MINUTE);
    await recordDemoOpen(db, demo!, NOW + (DEMO_DEDUP_MIN + 1) * MS_PER_MINUTE);
    expect((await s1.repos.demo.opensSince(0)).length).toBe(2);
    const stat = (await s1.repos.demo.stats())[0];
    expect(stat).toMatchObject({ slug, opens: 2 });
    expect(await createD1Repositories(db, b).demo.opensSince(0)).toEqual([]);
    expect(await resolveDemoLink(db, 'net-takogo')).toBeNull();
  });
});
