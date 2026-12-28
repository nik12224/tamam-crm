import { beforeEach, describe, expect, it } from 'vitest';
import { createAiToken } from '../auth/aiStore';
import { createSession, createUser } from '../auth/store';
import { AI_PERMISSIONS } from '../config/ai';
import { AUTH } from '../config/auth';
import { FUNNEL_TRIGGERS, resetSchemaCache } from '../db/schema';
import {
  DEFAULT_FUNNEL,
  FUNNEL_LIMITS,
  type IFunnelStage,
  type IFunnelState,
} from '../domain/funnel';
import type { TLeadDto } from '../domain/leadDto';
import app from '../index';
import { createD1Repositories } from '../repositories/d1';
import { handleRpc } from '../services/aiMcp';
import { leadCard } from '../telegram/screens';
import { createTestDb } from '../testing/d1Shim';

const BASE = 'https://crm.test';
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';
const OWN: IFunnelStage = { key: 'own_zamer001', name: 'Замер', color: '#EC4899', waits: false };

let db: D1Database;
let env: Record<string, unknown>;
let me: { id: string; cookie: string };
let other: { id: string; cookie: string };

const req = (method: string, path: string, body?: unknown, who = me) =>
  app.request(
    `${BASE}/api${path}`,
    {
      method,
      headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: who.cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  );
async function call<T>(method: string, path: string, body?: unknown, who = me): Promise<T> {
  const res = await req(method, path, body, who);
  expect(res.status, await res.clone().text()).toBeLessThan(300);
  return (await res.json()) as T;
}
const person = async (login: string) => {
  const u = (await createUser(db, { login, passwordHash: HASH, mustChange: false }, Date.now()))!;
  const token = await createSession(db, u.id, 'test', Date.now());
  return { id: u.id, cookie: `${AUTH.COOKIE}=${token}` };
};

const funnel = (who = me) => call<IFunnelState>('GET', '/v2/stages', undefined, who);
const put = async (stages: readonly IFunnelStage[], moves = {}, was?: number) =>
  req('PUT', '/v2/stages', { stages, moves, was: was ?? (await funnel()).updated });
const save = async (stages: readonly IFunnelStage[], moves = {}) =>
  expect((await put(stages, moves)).status).toBe(200);
const without = (...keys: string[]) => DEFAULT_FUNNEL.filter((s) => !keys.includes(s.key));
/** Своя стадия после «Связались». */
const withOwn = (over: Partial<IFunnelStage> = {}) => [
  ...DEFAULT_FUNNEL.slice(0, 2),
  { ...OWN, ...over },
  ...DEFAULT_FUNNEL.slice(2),
];
const newLead = async (stage: string, name = 'Зерно') =>
  (await call<{ lead: TLeadDto }>('POST', '/v2/leads', { name, stage })).lead;
const seen = async (id: string) =>
  (await call<{ items: TLeadDto[] }>('GET', '/v2/leads')).items.find((l) => l.id === id)!;
const move = async (id: string, stage: string) =>
  (await call<{ lead: TLeadDto }>('PATCH', `/v2/leads/${id}`, { stage })).lead;
const notes = async (id: string) =>
  (await call<{ items: { text: string }[] }>('GET', `/v2/leads/${id}/history`)).items.map(
    (h) => h.text,
  );
const touches = async () =>
  (await call<{ items: unknown[] }>('GET', '/v2/leads/touches?from=0')).items.length;

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  env = { DB: db, CRM_PASSWORD: 'x', CRM_TZ: 'UTC' };
  await app.request(`${BASE}/api/me`, {}, env);
  me = await person('zaur');
  other = await person('ivan');
});

describe('список стадий', () => {
  it('сначала стандартный, правки видит только сам человек', async () => {
    expect(await funnel()).toEqual({ stages: DEFAULT_FUNNEL, updated: 0 });
    await save(DEFAULT_FUNNEL.map((s) => (s.key === 'wrote' ? { ...s, name: ' Дозвон ' } : s)));
    expect((await funnel()).stages[1]!.name).toBe('Дозвон');
    expect((await funnel(other)).stages).toEqual(DEFAULT_FUNNEL);
  });

  it('стадии приходят вместе с лидами, правка поднимает номер живого обновления', async () => {
    const version = async () => (await call<{ version: number }>('GET', '/v2/changes')).version;
    const v = await version();
    await save(withOwn());
    expect(await version()).toBeGreaterThan(v);
    const { funnel: f } = await call<{ funnel: IFunnelState }>('GET', '/v2/leads');
    expect(f.stages.map((s) => s.key)).toContain(OWN.key);
  });

  it('«Новый» всегда первый, «Ждём оплату» последняя в работе, метка у встроенных не меняется', async () => {
    await save(
      [...withOwn()].reverse().map((s) => (s.key === OWN.key ? s : { ...s, waits: true })),
    );
    const { stages } = await funnel();
    expect(stages[0]!.key).toBe('new');
    expect(stages.slice(-3).map((s) => s.key)).toEqual(['paid', 'pause', 'lost']);
    expect(stages.filter((s) => s.waits).map((s) => s.key)).toEqual(['wrote']);
  });

  it.each([
    ['пустое название', withOwn({ name: '  ' })],
    ['повтор без учёта регистра', withOwn({ name: 'предложение' })],
    ['длинное название', withOwn({ name: 'я'.repeat(FUNNEL_LIMITS.NAME + 1) })],
    ['название «Клиент»', withOwn({ name: 'клиент' })],
    ['чужой цвет', withOwn({ color: 'red;background:url(//x)' })],
    ['неизвестный ключ', withOwn({ key: 'sms4' })],
    ['дважды одна стадия', [...withOwn(), { ...OWN, name: 'Ещё' }]],
    ...['new', 'wrote', 'paid', 'pause', 'lost'].map((key): [string, IFunnelStage[]] => [
      `нет ${key}`,
      without(key),
    ]),
    [
      'больше десяти в работе',
      [
        ...DEFAULT_FUNNEL,
        ...[1, 2, 3, 4, 5].map((n) => ({ ...OWN, key: `own_zamer00${n}`, name: `Своя ${n}` })),
      ],
    ],
  ])('не сохраняет: %s', async (_name, stages) => {
    expect((await put(stages)).status).toBe(422);
    expect((await funnel()).updated).toBe(0);
  });

  it('ровно десять в работе можно', async () => {
    const four = [1, 2, 3, 4].map((n) => ({ ...OWN, key: `own_zamer00${n}`, name: `Своя ${n}` }));
    await save([...DEFAULT_FUNNEL, ...four]);
  });

  it('стадии уже поменяли в другом месте: не затирает, отдаёт свежие', async () => {
    await save(withOwn());
    const res = await put(DEFAULT_FUNNEL, {}, 0);
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; details: IFunnelState };
    expect(body.error).toBe('stages_changed');
    expect(body.details.stages.map((s) => s.key)).toContain(OWN.key);
  });
});

describe('лид на своей стадии', () => {
  it('переходит туда и обратно с понятной историей, лишнего касания и метки нет', async () => {
    await save(withOwn());
    const { id } = await newLead('new');
    expect(await move(id, OWN.key)).toMatchObject({ stage: OWN.key, waitingSince: null });
    expect((await seen(id)).stage).toBe(OWN.key);
    expect(await touches()).toBe(0);
    await move(id, 'offer');
    expect((await seen(id)).stage).toBe('offer');
    expect(await notes(id)).toEqual([
      'Лид создан',
      'Стадия: Новый → Замер',
      'Стадия: Замер → Предложение',
    ]);
  });

  it('стадия «жду ответа» ставит метку, выход снимает', async () => {
    await save(withOwn({ waits: true }));
    const { id, waitingSince } = await newLead(OWN.key);
    expect(waitingSince).not.toBeNull();
    expect((await move(id, 'diag')).waitingSince).toBeNull();
    expect(await move(id, OWN.key)).toMatchObject({ nextActionOwner: 'client' });
  });

  it('другая правка и заметка стадию не трогают', async () => {
    await save(withOwn());
    const { id } = await newLead(OWN.key);
    await call('PATCH', `/v2/leads/${id}`, { city: 'Баку' });
    await call('POST', `/v2/leads/${id}/notes`, { text: 'Перезвонить' });
    expect((await seen(id)).stage).toBe(OWN.key);
    expect(await notes(id)).toEqual(['Лид создан', 'Перезвонить']);
  });

  it('массовый перевод меняет только тех, кто на другой стадии', async () => {
    await save(withOwn());
    const ids = [(await newLead(OWN.key, 'А')).id, (await newLead('replied', 'Б')).id];
    const bulk = (stage: string) =>
      call<{ affected: number }>('POST', '/v2/leads/bulk', { action: 'stage', ids, stage });
    expect((await bulk(OWN.key)).affected).toBe(1);
    expect((await bulk('replied')).affected).toBe(2);
  });

  it('«В паузу» из «Готово» снимает со своей стадии', async () => {
    await save(withOwn());
    const { id } = await newLead(OWN.key);
    await call('POST', `/v2/leads/${id}/complete-step`, { result: 'Думает', stage: 'pause' });
    expect((await seen(id)).stage).toBe('pause');
  });

  it('чужой и убранной стадии не бывает', async () => {
    const { id } = await newLead('new');
    expect((await req('PATCH', `/v2/leads/${id}`, { stage: OWN.key })).status).toBe(422);
    expect((await req('POST', '/v2/leads', { name: 'Б', stage: OWN.key })).status).toBe(422);
  });
});

describe('убрать стадию', () => {
  it('лиды переезжают куда выбрано, с записью в истории и без касаний', async () => {
    const { id, updated } = await newLead('offer');
    const alone = await newLead('new', 'Другой');
    await save(without('offer'), { offer: 'wrote' });
    expect(await seen(id)).toMatchObject({ stage: 'wrote', updated, waitingSince: null });
    expect((await notes(id)).at(-1)).toBe(
      'Стадия: Предложение → Связались (стадию «Предложение» убрали)',
    );
    expect(await notes(alone.id)).toEqual(['Лид создан']);
    expect(await touches()).toBe(0);
  });

  it('можно перенести на новую свою стадию и со своей на встроенную', async () => {
    const { id } = await newLead('diag');
    await save(
      withOwn().filter((s) => s.key !== 'diag'),
      { diag: OWN.key },
    );
    expect((await seen(id)).stage).toBe(OWN.key);
    await save(DEFAULT_FUNNEL, { [OWN.key]: 'diag' });
    expect((await seen(id)).stage).toBe('diag');
  });

  it('куда не выбрано или выбрана убранная: на предыдущую из оставшихся', async () => {
    const [a, b] = [await newLead('offer', 'А'), await newLead('diag', 'Б')];
    await save(without('offer', 'diag'), { offer: 'diag' });
    expect((await seen(a.id)).stage).toBe('replied');
    expect((await seen(b.id)).stage).toBe('replied');
  });

  it('старые ключи этой стадии тоже переезжают, чужие лиды нет', async () => {
    const old = { name: 'Старый', stage: 'razbor', history: [] };
    await call('PUT', '/leads/old', old);
    await call('PUT', '/leads/alien', old, other);
    await save(without('diag'), { diag: 'offer' });
    expect((await seen('old')).stage).toBe('offer');
    const { items } = await call<{ items: TLeadDto[] }>('GET', '/v2/leads', undefined, other);
    expect(items[0]!.stage).toBe('diag');
  });

  it('лид с убранной стадией из старого файла виден в воронке, а не пропадает', async () => {
    await save(without('offer', 'replied'));
    await call('PUT', '/leads/a', { name: 'А', stage: 'offer' });
    await call('PUT', '/leads/b', { name: 'Б', stage: 'replied', ownStage: OWN.key });
    expect((await seen('a')).stage).toBe('wrote');
    expect((await seen('b')).stage).toBe('wrote');
  });
});

describe('экспорт и импорт', () => {
  it('своя стадия переживает выгрузку и загрузку, старая CRM её снимает переносом', async () => {
    await save(withOwn());
    const { id } = await newLead(OWN.key);
    const [doc] = await call<{ data: Record<string, unknown> }[]>('GET', '/leads');
    expect(doc!.data).toMatchObject({ stage: 'replied', ownStage: OWN.key });
    await call('PUT', `/leads/${id}`, doc!.data);
    expect((await seen(id)).stage).toBe(OWN.key);
    await call('PUT', `/leads/${id}`, { ...doc!.data, stage: 'offer' });
    expect((await seen(id)).stage).toBe('offer');
  });
});

describe('нейросеть и бот', () => {
  const rpc = async (method: string, params?: object) => {
    const { record } = await createAiToken(
      db,
      { ownerId: me.id, name: 'Claude', kind: 'claude', permissions: AI_PERMISSIONS },
      Date.now(),
    );
    const ctx = { db, repos: createD1Repositories(db, me.id), tz: 'UTC', token: record };
    return (await handleRpc(ctx, {
      jsonrpc: '2.0',
      id: 1,
      method,
      params: { ...params },
    })) as {
      result: {
        isError?: boolean;
        tools: { name: string; inputSchema: { properties: { stage: { enum: string[] } } } }[];
        content: { text: string }[];
      };
    };
  };
  const tool = async (name: string, args: object) =>
    (await rpc('tools/call', { name, arguments: args })).result;

  it('нейросеть видит стадии человека и переводит по ключу или названию', async () => {
    await save(withOwn({ name: 'Замер дома' }).filter((s) => s.key !== 'diag'));
    const { id } = await newLead('new');
    const { tools } = (await rpc('tools/list')).result;
    const keys = tools.find((t) => t.name === 'change_stage')!.inputSchema.properties.stage.enum;
    expect(keys).toContain(OWN.key);
    expect(keys).not.toContain('diag');
    const done = await tool('change_stage', { id, stage: 'замер дома' });
    expect(JSON.parse(done.content[0]!.text).lead).toMatchObject({
      stage: OWN.key,
      stageLabel: 'Замер дома',
    });
    const list = await tool('list_leads', { stage: OWN.key });
    expect(JSON.parse(list.content[0]!.text).total).toBe(1);
    const progress = JSON.parse((await tool('get_progress', {})).content[0]!.text);
    expect(progress.pipeline.byStage).toContainEqual({
      stage: OWN.key,
      label: 'Замер дома',
      count: 1,
    });
    const profile = JSON.parse((await tool('get_profile', {})).content[0]!.text);
    expect(profile.stages).toContainEqual({ key: OWN.key, name: 'Замер дома' });
    const wrong = await tool('change_stage', { id, stage: 'diag' });
    expect(wrong.isError).toBe(true);
    expect(wrong.content[0]!.text).toContain('own_zamer001 «Замер дома»');
  });

  it('в карточке бота название экранировано', async () => {
    const stages = withOwn({ name: '<b>Замер' });
    await save(stages);
    const { id } = await newLead(OWN.key);
    const lead = (await createD1Repositories(db, me.id).leads.get(id))!;
    const card = leadCard('a:0', lead, stages, { today: '2026-12-28', time: '10:00' }, BASE);
    expect(card.text).toContain('Стадия: &lt;b&gt;Замер');
  });
});

it('миграция создаёт то же, что ensureSchema, и полностью откатывается', async () => {
  const moduleName = 'node:fs';
  const { readFileSync } = (await import(/* @vite-ignore */ moduleName)) as {
    readFileSync: (path: string, enc: 'utf8') => string;
  };
  const up = readFileSync('migrations/202612282330_own_stages.sql', 'utf8');
  const down = readFileSync('migrations/down/202612282330_own_stages.down.sql', 'utf8');
  const flat = (q: string) => q.replace(/\s+/g, ' ').replace(/;$/, '').trim();
  const { results } = await db
    .prepare(
      `SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND tbl_name = 'lead_funnels'`,
    )
    .all<{ type: string; name: string; sql: string }>();
  expect(results).toHaveLength(FUNNEL_TRIGGERS.length + 1);
  for (const r of results) {
    const sql = r.sql.replace(/^CREATE (TABLE|TRIGGER) /, 'CREATE $1 IF NOT EXISTS ');
    expect(flat(up), r.name).toContain(flat(sql));
    expect(down).toContain(`DROP ${r.type.toUpperCase()} IF EXISTS ${r.name};`);
  }
  expect(up).toContain('ALTER TABLE leads ADD COLUMN own_stage TEXT;');
  expect(down).toContain('ALTER TABLE leads DROP COLUMN own_stage;');
});
