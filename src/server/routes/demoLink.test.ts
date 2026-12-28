import { beforeEach, describe, expect, it } from 'vitest';
import { createSession, createUser } from '../auth/store';
import { AUTH } from '../config/auth';
import { resetSchemaCache } from '../db/schema';
import app from '../index';
import { createD1Repositories } from '../repositories/d1';
import { createTestDb } from '../testing/d1Shim';

const BASE = 'https://crm.test';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const TARGET = 'https://demo.test/zerno?a=1&b="2"';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1';
const META_ASN = 32934;
const HOME_ASN = 12389;

let db: D1Database;
let env: Record<string, unknown>;
let ownerId: string;
let cookie: string;

/** Запрос по ссылке. asn кладём туда же, куда его кладёт Cloudflare. */
const visit = (
  method: string,
  { ua = PHONE, asn = HOME_ASN, headers = {} as Record<string, string>, slug = 'zerno' } = {},
) => {
  const request = new Request(`${BASE}/d/${slug}`, {
    method,
    headers: { 'User-Agent': ua, ...headers },
  });
  Object.defineProperty(request, 'cf', { value: { asn } });
  return app.request(request, undefined, env);
};
const opens = async () => (await createD1Repositories(db, ownerId).demo.opensSince(0)).length;

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  env = { DB: db, CRM_PASSWORD: 'x', ASSETS: { fetch: async () => new Response('page') } };
  await app.request(`${BASE}/api/version`, undefined, env);
  const owner = await createUser(db, { login: 'owner', passwordHash: HASH, mustChange: false }, 1);
  ownerId = owner!.id;
  cookie = `${AUTH.COOKIE}=${await createSession(db, ownerId, 'test', Date.now())}`;
  const repos = createD1Repositories(db, ownerId);
  await repos.sites.upsert({
    id: 's1',
    leadId: null,
    title: 'Зерно',
    kind: 'demo',
    url: TARGET,
    city: '',
    niche: '',
    note: '',
    created: 1,
    updated: 1,
  });
  await repos.demo.create('s1', 'zerno', 1);
});

describe('открытие демо по ссылке лида', () => {
  it('скачать ссылку под видом браузера мало: открытие не записывается', async () => {
    const r = await visit('GET');
    expect(r.status).toBe(200);
    expect(await opens()).toBe(0);
  });

  it('страница-мостик ведёт на демо, адрес экранирован, скрипт под защитой', async () => {
    const r = await visit('GET');
    const html = await r.text();
    expect(html).toContain('href="https://demo.test/zerno?a=1&amp;b=&quot;2&quot;"');
    const nonce = /script-src 'nonce-([^']+)'/.exec(
      r.headers.get('Content-Security-Policy') ?? '',
    )?.[1];
    expect(html).toContain(`<script nonce="${nonce}">`);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(r.headers.get('Referrer-Policy')).toBe('no-referrer');
  });

  it('живой лид: отметка от страницы записывается один раз', async () => {
    expect((await visit('POST')).status).toBe(204);
    expect((await visit('POST')).status).toBe(204);
    expect(await opens()).toBe(1);
  });

  it('робот из сети Instagram не считается, даже если выполнил скрипт', async () => {
    const r = await visit('GET', { asn: META_ASN });
    expect(r.status).toBe(302);
    expect(r.headers.get('Location')).toBe(TARGET);
    await visit('POST', { asn: META_ASN });
    expect(await opens()).toBe(0);
  });

  it('превью, HEAD и вошедший в CRM человек: сразу на демо, без записи', async () => {
    expect((await visit('GET', { ua: 'WhatsApp/2.23.20' })).status).toBe(302);
    expect((await visit('HEAD')).status).toBe(302);
    expect((await visit('GET', { headers: { Cookie: cookie } })).status).toBe(302);
    await visit('POST', { headers: { Cookie: cookie } });
    await visit('POST', { ua: 'WhatsApp/2.23.20' });
    expect(await opens()).toBe(0);
  });

  it('несуществующая ссылка: 404', async () => {
    expect((await visit('GET', { slug: 'net-takogo' })).status).toBe(404);
    expect((await visit('POST', { slug: 'net-takogo' })).status).toBe(404);
  });
});
