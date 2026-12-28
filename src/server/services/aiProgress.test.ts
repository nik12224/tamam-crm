import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FUNNEL } from '../domain/funnel';
import { createAiToken } from '../auth/aiStore';
import { createUser, getUserSettings, saveUserSettings } from '../auth/store';
import { AI_PRESETS } from '../config/ai';
import { MS_PER_DAY, MS_PER_HOUR } from '../config/time';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { emptyLead, type TLeadRecord } from '../domain/lead';
import { MENTOR_PROMPTS, mentorLevel } from '../domain/mentor';
import { createD1Repositories } from '../repositories/d1';
import { createTestDb } from '../testing/d1Shim';
import { getProfile, type IAiContext } from './aiActions';
import { handleRpc } from './aiMcp';
import { buildProgress, STALE_DAYS } from './aiProgress';

// 18.12.2026 12:00 UTC
const NOW = Date.UTC(2026, 11, 18, 12);
const day = (n: number) => NOW - n * MS_PER_DAY;

const lead = (id: string, over: Partial<TLeadRecord> = {}): TLeadRecord => ({
  ...emptyLead(id, NOW),
  name: id,
  ...over,
});
const touchesOn = (daysAgo: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ leadId: `t${daysAgo}-${i}`, at: day(daysAgo) }));

describe('уровень наставника', () => {
  it('считается по опыту продаж, без работ профи не бывает', () => {
    expect(mentorLevel(null, null)).toBeNull();
    expect(mentorLevel(2, null)).toBeNull();
    expect(mentorLevel(2, 0)).toBe('novice');
    expect(mentorLevel(0, 1)).toBe('middle');
    expect(mentorLevel(0, 2)).toBe('middle');
    expect(mentorLevel(1, 2)).toBe('pro');
    expect(mentorLevel(null, 2)).toBe('pro');
  });
});

describe('мои успехи', () => {
  const base = { funnel: DEFAULT_FUNNEL, demoOpens: [], goal: 3, now: NOW, tz: 'UTC' };

  it('касания по дням, норма и серия', () => {
    const touches = [
      ...touchesOn(0, 1),
      ...touchesOn(1, 3),
      ...touchesOn(2, 4),
      ...touchesOn(4, 5),
    ];
    const p = buildProgress({ ...base, leads: [], touches });
    expect(p.today).toEqual({ date: '2026-12-18', touches: 1, goal: 3, left: 2, goalMet: false });
    expect(p.week.byDay).toHaveLength(7);
    expect(p.week.touches).toBe(13);
    expect(p.week.daysGoalMet).toBe(3);
    // сегодня день ещё идёт, поэтому серия: вчера и позавчера, день 3 назад прервал
    expect(p.week.streakDays).toBe(2);
  });

  it('сегодняшняя норма продлевает серию', () => {
    const p = buildProgress({
      ...base,
      leads: [],
      touches: [...touchesOn(0, 3), ...touchesOn(1, 3)],
    });
    expect(p.week.streakDays).toBe(2);
  });

  it('дни считает по часовому поясу человека', () => {
    // 18.12 22:30 UTC это уже 19.12 в Баку
    const late = { leadId: 'x', at: Date.UTC(2026, 11, 18, 22, 30) };
    const p = buildProgress({
      ...base,
      tz: 'Asia/Baku',
      now: late.at + MS_PER_HOUR,
      leads: [],
      touches: [late],
    });
    expect(p.today.date).toBe('2026-12-19');
    expect(p.today.touches).toBe(1);
  });

  it('клиент не лид в воронке, но его шаг со сроком остаётся делом', () => {
    const client = { stage: 'paid', projectPaid: true, updated: day(STALE_DAYS + 3) } as const;
    const p = buildProgress({
      ...base,
      touches: [],
      leads: [lead('a', client), lead('b', { ...client, nextDate: '2026-12-18' })],
    });
    expect(p.pipeline).toMatchObject({ total: 2, active: 0, clients: 2 });
    expect(p.pipeline.byStage.find((x) => x.stage === 'paid')?.count).toBe(0);
    expect(p.attention).toMatchObject({ dueToday: 1, noStep: 0, staleCount: 0 });
  });

  it('просрочки, шаги, ожидание и заброшенные только у лидов в работе', () => {
    const leads = [
      lead('overdue', { nextDate: '2026-12-10', updated: NOW }),
      lead('today', { nextDate: '2026-12-18', updated: NOW }),
      lead('nostep', { updated: day(STALE_DAYS + 3) }),
      lead('waiting', {
        nextDate: '2026-12-20',
        waitingSince: day(2),
        updated: day(STALE_DAYS + 1),
      }),
      lead('lost', { stage: 'lost', nextDate: '2026-12-01', updated: day(30) }),
      lead('legacy', { stage: 'warm', nextDate: '2026-12-25', updated: NOW, created: day(30) }),
    ];
    const p = buildProgress({ ...base, leads, touches: [] });
    expect(p.attention).toMatchObject({
      overdue: 1,
      dueToday: 1,
      noStep: 1,
      waitingReply: 1,
      staleCount: 2,
    });
    expect(p.attention.stale.map((s) => s.name)).toEqual(['nostep', 'waiting']);
    expect(p.attention.stale[0]!.daysSilent).toBe(STALE_DAYS + 3);
    expect(p.pipeline.active).toBe(5);
    expect(p.pipeline.byStage.find((s) => s.stage === 'replied')!.count).toBe(1);
    expect(p.week.newLeads).toBe(5);
  });
});

describe('наставник в MCP', () => {
  let db: D1Database;
  let ctx: IAiContext;

  beforeEach(async () => {
    resetSchemaCache();
    db = await createTestDb();
    await ensureSchema(db);
    const owner = (await createUser(
      db,
      { login: 'zaur', passwordHash: 'pbkdf2$sha256$1$AAAA$AAAA', mustChange: false },
      NOW,
    ))!.id;
    const { record } = await createAiToken(
      db,
      { ownerId: owner, name: 'Claude', kind: 'claude', permissions: AI_PRESETS.viewer },
      NOW,
    );
    ctx = { db, repos: createD1Repositories(db, owner), tz: 'UTC', token: record };
  });

  it('инструкция называет нейросеть наставником, сценарии отдаются', async () => {
    const init = (await handleRpc(ctx, { jsonrpc: '2.0', id: 1, method: 'initialize' })) as {
      result: { instructions: string; capabilities: Record<string, unknown> };
    };
    expect(init.result.instructions).toContain('наставник');
    expect(init.result.capabilities).toHaveProperty('prompts');
    const list = (await handleRpc(ctx, { jsonrpc: '2.0', id: 2, method: 'prompts/list' })) as {
      result: { prompts: { name: string }[] };
    };
    expect(list.result.prompts.map((p) => p.name)).toEqual(MENTOR_PROMPTS.map((p) => p.name));
    const got = (await handleRpc(ctx, {
      jsonrpc: '2.0',
      id: 3,
      method: 'prompts/get',
      params: { name: 'evening_review' },
    })) as { result: { messages: { content: { text: string } }[] } };
    expect(got.result.messages[0]!.content.text).toContain('get_progress');
    const bad = (await handleRpc(ctx, {
      jsonrpc: '2.0',
      id: 4,
      method: 'prompts/get',
      params: { name: 'nope' },
    })) as { error: { message: string } };
    expect(bad.error.message).toBe('Нет такого сценария');
  });

  it('get_progress отвечает цифрами, профиль отдаёт стиль наставника', async () => {
    const call = (await handleRpc(ctx, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'get_progress', arguments: {} },
    })) as { result: { content: { text: string }[]; isError?: boolean } };
    expect(call.result.isError).toBeUndefined();
    const data = JSON.parse(call.result.content[0]!.text);
    expect(data.today.goal).toBe(20);
    expect(data.pipeline.total).toBe(0);

    expect((await getProfile(ctx)).mentor.level).toBeNull();
    const s = await getUserSettings(db, ctx.token.ownerId);
    await saveUserSettings(db, ctx.token.ownerId, {
      ...s,
      profile: { ...s.profile, skill: 0, sales: 0, onboarding: 'done' },
    });
    const p = await getProfile(ctx);
    expect(p.mentor.level).toBe('Новичок');
    expect(p.mentor.style).toContain('1-2 простых шага');
  });
});
