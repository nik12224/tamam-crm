import { ADVICE } from '../config/advice';
import { hashToken, newToken } from './tokens';

/**
 * Помощники «Совета»: программа на компьютере человека, которая берёт задания и отвечает через его Claude.
 * Ключ помощника умеет только это, ни читать лидов, ни править CRM он не может. SQL только здесь.
 */
export interface IHelper {
  id: string;
  ownerId: string;
  name: string;
  created: number;
  lastSeen: number | null;
}

interface IHelperRow {
  id: string;
  owner_id: string;
  name: string;
  created: number;
  last_seen: number | null;
}

const toHelper = (r: IHelperRow): IHelper => ({
  id: r.id,
  ownerId: r.owner_id,
  name: r.name,
  created: Number(r.created),
  lastSeen: r.last_seen === null ? null : Number(r.last_seen),
});

/** Новый помощник. Ключ возвращается один раз, в базе только его хеш. */
export async function createHelper(
  db: D1Database,
  ownerId: string,
  name: string,
  now: number,
): Promise<{ token: string; helper: IHelper }> {
  const token = `${ADVICE.TOKEN_PREFIX}${newToken()}`;
  const id = crypto.randomUUID();
  await db
    .prepare(
      'INSERT INTO advice_helpers (id, owner_id, name, token_hash, created) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(id, ownerId, name, await hashToken(token), now)
    .run();
  return { token, helper: { id, ownerId, name, created: now, lastSeen: null } };
}

/** Живой помощник по ключу. Отключённые помощники и отключённые люди не проходят. */
export async function findHelper(db: D1Database, raw: string): Promise<IHelper | null> {
  if (!raw.startsWith(ADVICE.TOKEN_PREFIX)) return null;
  const row = await db
    .prepare(
      `SELECT h.id, h.owner_id, h.name, h.created, h.last_seen FROM advice_helpers h
       JOIN users u ON u.id = h.owner_id
       WHERE h.token_hash = ? AND h.revoked = 0 AND u.disabled = 0`,
    )
    .bind(await hashToken(raw))
    .first<IHelperRow>();
  return row ? toHelper(row) : null;
}

/** «Помощник отозвался»: пишем не чаще ADVICE.TOUCH_EVERY_MS, чтобы не тратить записи в базу. */
export async function touchHelper(db: D1Database, helper: IHelper, now: number): Promise<void> {
  if (helper.lastSeen !== null && now - helper.lastSeen < ADVICE.TOUCH_EVERY_MS) return;
  await db
    .prepare('UPDATE advice_helpers SET last_seen = ? WHERE id = ?')
    .bind(now, helper.id)
    .run();
}

export async function listHelpers(db: D1Database, ownerId: string): Promise<IHelper[]> {
  const { results } = await db
    .prepare(
      'SELECT id, owner_id, name, created, last_seen FROM advice_helpers WHERE owner_id = ? AND revoked = 0 ORDER BY created',
    )
    .bind(ownerId)
    .all<IHelperRow>();
  return results.map(toHelper);
}

/** Отключает помощника: его ключ больше не работает. */
export async function revokeHelper(db: D1Database, ownerId: string, id: string): Promise<boolean> {
  const res = await db
    .prepare('UPDATE advice_helpers SET revoked = 1 WHERE id = ? AND owner_id = ? AND revoked = 0')
    .bind(id, ownerId)
    .run();
  return res.meta.changes > 0;
}

/** Помощник онлайн, если отзывался совсем недавно. */
export const isOnline = (h: IHelper, now: number): boolean =>
  h.lastSeen !== null && now - h.lastSeen <= ADVICE.ONLINE_MS;
