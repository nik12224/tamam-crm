import { AI, AI_PERMISSIONS, type TAiKind, type TAiPermission } from '../config/ai';
import { hashToken, newToken } from './tokens';

/** Токены нейросетей и журнал их действий. SQL только здесь. */
export interface IAiToken {
  id: string;
  ownerId: string;
  name: string;
  kind: TAiKind;
  permissions: TAiPermission[];
  created: number;
  lastUsed: number | null;
  revoked: boolean;
}

interface ITokenRow {
  id: string;
  owner_id: string;
  name: string;
  kind: string;
  permissions: string;
  created: number;
  last_used: number | null;
  revoked: number;
}

export interface IAiLogRow {
  id: number;
  tokenName: string;
  at: number;
  action: string;
  leadId: string;
  summary: string;
}

const parsePermissions = (raw: string): TAiPermission[] => {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? AI_PERMISSIONS.filter((p) => (v as unknown[]).includes(p)) : [];
  } catch {
    return [];
  }
};

const toToken = (r: ITokenRow): IAiToken => ({
  id: r.id,
  ownerId: r.owner_id,
  name: r.name,
  kind: (r.kind === 'claude' || r.kind === 'chatgpt' ? r.kind : 'other') as TAiKind,
  permissions: parsePermissions(r.permissions),
  created: r.created,
  lastUsed: r.last_used,
  revoked: r.revoked === 1,
});

const COLS = 'id, owner_id, name, kind, permissions, created, last_used, revoked';

/** Создаёт токен. Сам токен возвращается один раз, в базе остаётся только его хеш. */
export async function createAiToken(
  db: D1Database,
  input: { ownerId: string; name: string; kind: TAiKind; permissions: readonly TAiPermission[] },
  now: number,
): Promise<{ token: string; record: IAiToken }> {
  const token = `${AI.TOKEN_PREFIX}${newToken()}`;
  const id = crypto.randomUUID();
  const permissions = AI_PERMISSIONS.filter((p) => input.permissions.includes(p));
  await db
    .prepare(
      'INSERT INTO ai_tokens (id, owner_id, name, kind, token_hash, permissions, created) VALUES (?,?,?,?,?,?,?)',
    )
    .bind(
      id,
      input.ownerId,
      input.name,
      input.kind,
      await hashToken(token),
      JSON.stringify(permissions),
      now,
    )
    .run();
  return {
    token,
    record: {
      id,
      ownerId: input.ownerId,
      name: input.name,
      kind: input.kind,
      permissions,
      created: now,
      lastUsed: null,
      revoked: false,
    },
  };
}

/** Живой токен по тому, что прислала нейросеть. Отключённые токены и отключённые люди не проходят. */
export async function findAiToken(db: D1Database, raw: string): Promise<IAiToken | null> {
  if (!raw.startsWith(AI.TOKEN_PREFIX)) return null;
  const row = await db
    .prepare(
      `SELECT t.id, t.owner_id, t.name, t.kind, t.permissions, t.created, t.last_used, t.revoked
       FROM ai_tokens t JOIN users u ON u.id = t.owner_id
       WHERE t.token_hash = ? AND t.revoked = 0 AND u.disabled = 0`,
    )
    .bind(await hashToken(raw))
    .first<ITokenRow>();
  return row ? toToken(row) : null;
}

export async function touchAiToken(db: D1Database, token: IAiToken, now: number): Promise<void> {
  if (token.lastUsed !== null && now - token.lastUsed < AI.TOUCH_EVERY_MS) return;
  await db.prepare('UPDATE ai_tokens SET last_used = ? WHERE id = ?').bind(now, token.id).run();
}

export async function listAiTokens(db: D1Database, ownerId: string): Promise<IAiToken[]> {
  const { results } = await db
    .prepare(
      `SELECT ${COLS} FROM ai_tokens WHERE owner_id = ? AND revoked = 0 ORDER BY created DESC`,
    )
    .bind(ownerId)
    .all<ITokenRow>();
  return results.map(toToken);
}

/** Меняет права живого токена, ссылка подключения остаётся прежней. */
export async function setAiTokenPermissions(
  db: D1Database,
  ownerId: string,
  id: string,
  permissions: readonly TAiPermission[],
): Promise<IAiToken | null> {
  const list = AI_PERMISSIONS.filter((p) => permissions.includes(p));
  const res = await db
    .prepare('UPDATE ai_tokens SET permissions = ? WHERE id = ? AND owner_id = ? AND revoked = 0')
    .bind(JSON.stringify(list), id, ownerId)
    .run();
  if ((res.meta?.changes ?? 0) === 0) return null;
  const row = await db
    .prepare(`SELECT ${COLS} FROM ai_tokens WHERE id = ? AND owner_id = ?`)
    .bind(id, ownerId)
    .first<ITokenRow>();
  return row ? toToken(row) : null;
}

/** «Отключить»: токен перестаёт работать сразу, запись остаётся ради журнала. */
export async function revokeAiToken(db: D1Database, ownerId: string, id: string): Promise<boolean> {
  const res = await db
    .prepare('UPDATE ai_tokens SET revoked = 1 WHERE id = ? AND owner_id = ? AND revoked = 0')
    .bind(id, ownerId)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function addAiLog(
  db: D1Database,
  row: { token: IAiToken; at: number; action: string; leadId: string; summary: string },
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO ai_log (owner_id, token_id, token_name, at, action, lead_id, summary) VALUES (?,?,?,?,?,?,?)',
    )
    .bind(
      row.token.ownerId,
      row.token.id,
      row.token.name,
      row.at,
      row.action,
      row.leadId,
      row.summary.slice(0, AI.SUMMARY_MAX),
    )
    .run();
}

export async function listAiLog(
  db: D1Database,
  ownerId: string,
  limit = AI.LOG_LIST,
): Promise<IAiLogRow[]> {
  const { results } = await db
    .prepare(
      'SELECT id, token_name, at, action, lead_id, summary FROM ai_log WHERE owner_id = ? ORDER BY at DESC, id DESC LIMIT ?',
    )
    .bind(ownerId, limit)
    .all<{
      id: number;
      token_name: string;
      at: number;
      action: string;
      lead_id: string;
      summary: string;
    }>();
  return results.map((r) => ({
    id: r.id,
    tokenName: r.token_name,
    at: r.at,
    action: r.action,
    leadId: r.lead_id,
    summary: r.summary,
  }));
}
