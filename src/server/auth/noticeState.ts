import { MS_PER_DAY } from '../config/time';

/** Отметки по уведомлениям помощника. SQL только здесь. */
export interface INoticeMark {
  id: string;
  read: boolean;
  popped: boolean;
}

/** Сколько дней помним отметки: уведомления привязаны к дате и позже уже не нужны. */
export const NOTICE_KEEP_DAYS = 14;

export async function listNoticeState(db: D1Database, ownerId: string): Promise<INoticeMark[]> {
  const { results } = await db
    .prepare('SELECT notice_id, read, popped FROM notice_state WHERE owner_id = ?')
    .bind(ownerId)
    .all<{ notice_id: string; read: number; popped: number }>();
  return results.map((r) => ({ id: r.notice_id, read: r.read === 1, popped: r.popped === 1 }));
}

/**
 * Ставит отметки. Флаги только поднимаются (прочитанное не становится непрочитанным),
 * а старые строки заодно удаляются.
 */
export async function markNotices(
  db: D1Database,
  ownerId: string,
  ids: readonly string[],
  flags: { read?: boolean; popped?: boolean },
  now: number,
): Promise<void> {
  const read = flags.read ? 1 : 0;
  const popped = flags.popped ? 1 : 0;
  await db.batch([
    db
      .prepare('DELETE FROM notice_state WHERE owner_id = ? AND at < ?')
      .bind(ownerId, now - NOTICE_KEEP_DAYS * MS_PER_DAY),
    ...ids.map((id) =>
      db
        .prepare(
          `INSERT INTO notice_state (owner_id, notice_id, read, popped, at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(owner_id, notice_id) DO UPDATE SET
             read = MAX(read, excluded.read), popped = MAX(popped, excluded.popped), at = excluded.at`,
        )
        .bind(ownerId, id, read, popped, now),
    ),
  ]);
}
