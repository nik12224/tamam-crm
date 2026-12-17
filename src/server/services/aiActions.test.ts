import { beforeEach, describe, expect, it } from 'vitest';
import {
  createAiToken,
  findAiToken,
  listAiLog,
  listAiTokens,
  revokeAiToken,
} from '../auth/aiStore';
import { createUser } from '../auth/store';
import { AI_PRESETS, type TAiPermission } from '../config/ai';
import { ensureSchema, resetSchemaCache } from '../db/schema';
import { createD1Repositories } from '../repositories/d1';
import { createTestDb } from '../testing/d1Shim';
import {
  addNote,
  changeStage,
  createLeadAi,
  getLead,
  listLeads,
  setNext,
  suggestNext,
  updateFields,
  type IAiContext,
} from './aiActions';
import { handleRpc } from './aiMcp';
import { createLead } from './leadService';

const CTX = { now: 1_800_000_000_000, stamp: '16.12.2026 10:00' };
const HASH = 'pbkdf2$sha256$1$AAAA$AAAA';

let db: D1Database;
let ownerId: string;
let otherId: string;

async function context(perms: readonly TAiPermission[], owner = ownerId): Promise<IAiContext> {
  const { record } = await createAiToken(
    db,
    { ownerId: owner, name: 'Claude', kind: 'claude', permissions: perms },
    CTX.now,
  );
  return { db, repos: createD1Repositories(db, owner), tz: 'UTC', token: record };
}

beforeEach(async () => {
  resetSchemaCache();
  db = await createTestDb();
  await ensureSchema(db);
  ownerId = (await createUser(
    db,
    { login: 'zaur', passwordHash: HASH, mustChange: false },
    CTX.now,
  ))!.id;
  otherId = (await createUser(
    db,
    { login: 'ivan', passwordHash: HASH, mustChange: false },
    CTX.now,
  ))!.id;
  await createD1Repositories(db, ownerId).leads.create(
    createLead('l1', { name: 'Зерно', phone: '+7 900 000-00-12' }, CTX),
  );
  await createD1Repositories(db, otherId).leads.create(createLead('x1', { name: 'Чужой' }, CTX));
});

describe('токены', () => {
  it('в базе только хеш: токен находится, после отключения нет', async () => {
    const { token, record } = await createAiToken(
      db,
      { ownerId, name: 'GPT', kind: 'chatgpt', permissions: ['read'] },
      CTX.now,
    );
    expect(token.startsWith('tcrm_')).toBe(true);
    expect((await findAiToken(db, token))?.id).toBe(record.id);
    expect(await findAiToken(db, 'tcrm_nope')).toBeNull();
    expect(await findAiToken(db, token.replace('tcrm_', ''))).toBeNull();
    const row = await db
      .prepare('SELECT token_hash FROM ai_tokens')
      .first<{ token_hash: string }>();
    expect(row?.token_hash).not.toContain(token);
    expect(await revokeAiToken(db, otherId, record.id)).toBe(false);
    expect(await revokeAiToken(db, ownerId, record.id)).toBe(true);
    expect(await findAiToken(db, token)).toBeNull();
    expect(await listAiTokens(db, ownerId)).toHaveLength(0);
  });
});

describe('права и журнал', () => {
  it('«Только смотреть» не пишет и не меняет', async () => {
    const ctx = await context(AI_PRESETS.viewer);
    expect((await listLeads(ctx, {})).items.map((l) => l.id)).toEqual(['l1']);
    await expect(addNote(ctx, 'l1', 'привет')).rejects.toMatchObject({ code: 'no_permission' });
    await expect(changeStage(ctx, 'l1', 'wrote')).rejects.toMatchObject({ status: 403 });
    await expect(createLeadAi(ctx, { name: 'Н' })).rejects.toMatchObject({ code: 'no_permission' });
  });

  it('чужих лидов не видно и не тронуть', async () => {
    const ctx = await context(AI_PRESETS.full);
    await expect(getLead(ctx, 'x1')).rejects.toMatchObject({ code: 'not_found' });
    await expect(addNote(ctx, 'x1', 'hi')).rejects.toMatchObject({ code: 'not_found' });
    expect((await listLeads(ctx, { q: 'Чужой' })).items).toEqual([]);
  });

  it('«Помощник»: заметка и стадия с пометкой ИИ, шаг только предлагается', async () => {
    const ctx = await context(AI_PRESETS.helper);
    await addNote(ctx, 'l1', 'Просил перезвонить');
    await changeStage(ctx, 'l1', 'replied');
    await suggestNext(ctx, 'l1', { text: 'Позвонить', date: '2026-12-20' });
    await expect(setNext(ctx, 'l1', { text: 'Позвонить' })).rejects.toMatchObject({
      code: 'no_permission',
    });
    const { lead, history } = await getLead(ctx, 'l1');
    expect(lead.stage).toBe('replied');
    expect(lead.next).toBe('');
    const texts = history.map((h) => h.text);
    expect(texts).toContain('Просил перезвонить (ИИ: Claude)');
    expect(texts.some((t) => t.startsWith('Стадия:') && t.endsWith('(ИИ: Claude)'))).toBe(true);
    expect(texts.some((t) => t.startsWith('Предлагает следующий шаг: Позвонить до 20.12'))).toBe(
      true,
    );
    const log = await listAiLog(db, ownerId);
    expect(log.map((l) => l.action).sort()).toEqual(['note', 'stage', 'suggest_next']);
    expect(await listAiLog(db, otherId)).toEqual([]);
  });

  it('создание: дубликат по телефону даёт 409, с allowDuplicate проходит', async () => {
    const ctx = await context(AI_PRESETS.helper);
    await expect(
      createLeadAi(ctx, { name: 'Копия', phone: '8 900 000 00 12' }),
    ).rejects.toMatchObject({ status: 409, code: 'duplicate' });
    const made = await createLeadAi(ctx, {
      name: 'Копия',
      phone: '8 900 000 00 12',
      allowDuplicate: true,
    });
    expect(made.lead.name).toBe('Копия');
  });

  it('правка и шаг с полным доступом пишут «было → стало»', async () => {
    const ctx = await context(AI_PRESETS.full);
    await updateFields(ctx, 'l1', { city: 'Баку' });
    await setNext(ctx, 'l1', { text: 'Отправить демо', date: '2026-12-21' });
    const { lead, history } = await getLead(ctx, 'l1');
    expect(lead.city).toBe('Баку');
    expect(lead.next).toBe('Отправить демо');
    expect(history.some((h) => h.text.includes('Город: пусто → Баку'))).toBe(true);
    expect((await listAiLog(db, ownerId))[0]?.summary).toContain('Отправить демо');
  });
});

describe('правка ссылок и номеров', () => {
  it('добавляет и убирает ссылки и доп. номера точечно, пишет в историю', async () => {
    const ctx = await context(AI_PRESETS.helper);
    await updateFields(ctx, 'l1', {
      addLinks: ['https://instagram.com/leyla', 'https://t.me/leyla'],
      addContacts: [{ phone: '+7 900 111 22 33', label: 'директор' }],
      pains: 'Нет сайта',
    });
    await updateFields(ctx, 'l1', {
      addLinks: ['HTTPS://instagram.com/LEYLA'],
      removeLinks: ['https://t.me/leyla'],
    });
    const { lead, history } = await getLead(ctx, 'l1');
    expect(lead.links).toEqual(['https://instagram.com/leyla']);
    expect(lead.contacts).toEqual([{ phone: '79001112233', label: 'директор' }]);
    expect(lead.pains).toBe('Нет сайта');
    expect(history.some((h) => h.text.includes('Ссылки: + https://instagram.com/leyla'))).toBe(
      true,
    );
    expect(history.some((h) => h.text.includes('Доп. номера: + 79001112233 (директор)'))).toBe(
      true,
    );
  });

  it('доп. номер, который уже есть у другого лида, даёт 409', async () => {
    const ctx = await context(AI_PRESETS.helper);
    await createD1Repositories(db, ownerId).leads.create(
      createLead('l2', { name: 'Второй', phone: '+7 900 555-44-33' }, CTX),
    );
    await expect(
      updateFields(ctx, 'l1', { addContacts: [{ phone: '8 900 555 44 33', label: 'менеджер' }] }),
    ).rejects.toMatchObject({ status: 409, code: 'duplicate' });
  });

  it('опасную ссылку не принимает схема', async () => {
    const { aiEditSchema } = await import('../validation/ai');
    expect(aiEditSchema.safeParse({ addLinks: ['javascript:alert(1)'] }).success).toBe(false);
  });
});

describe('MCP', () => {
  it('показывает только разрешённые действия и вызывает их', async () => {
    const ctx = await context(AI_PRESETS.viewer);
    const init = (await handleRpc(ctx, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26' },
    })) as { result: { protocolVersion: string } };
    expect(init.result.protocolVersion).toBe('2025-03-26');
    const list = (await handleRpc(ctx, { jsonrpc: '2.0', id: 2, method: 'tools/list' })) as {
      result: { tools: { name: string }[] };
    };
    expect(list.result.tools.map((t) => t.name)).toEqual(['list_leads', 'get_lead']);
    const call = (await handleRpc(ctx, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'list_leads', arguments: { q: 'Зерно' } },
    })) as { result: { content: { text: string }[] } };
    expect(JSON.parse(call.result.content[0]!.text).items).toHaveLength(1);
    const denied = (await handleRpc(ctx, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'add_note', arguments: { id: 'l1', text: 'x' } },
    })) as { result: { isError: boolean; content: { text: string }[] } };
    expect(denied.result.isError).toBe(true);
    expect(denied.result.content[0]!.text).toContain('не разрешено');
    expect(
      await handleRpc(ctx, { jsonrpc: '2.0', method: 'notifications/initialized' }),
    ).toBeNull();
  });
});
