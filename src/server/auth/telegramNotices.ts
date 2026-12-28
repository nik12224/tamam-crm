import { MS_PER_DAY, MS_PER_SECOND } from '../config/time';
import { NOTIFY, TELEGRAM } from '../config/telegram';

/** Что бот присылает сам: что пора отправить и что уже отправлено. SQL только здесь. */
export interface IStepRow {
  owner_id: string;
  id: string;
  next_date: string;
  next_time: string;
}
export interface IDemoRow {
  owner_id: string;
  site_id: string;
  at: number;
  lead_id: string | null;
  who: string;
  phone: string;
}
interface ISentRow {
  owner_id: string;
  notice_id: string;
  at: number;
  tries: number;
  done: number;
}

const DATE_LENGTH = 'ГГГГ-ММ-ДД'.length;
const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, DATE_LENGTH);
const RETRY_AFTER_MS = NOTIFY.RETRY_AFTER_SECONDS * MS_PER_SECOND;

export const sentKey = (ownerId: string, noticeId: string): string => `${ownerId}|${noticeId}`;

/**
 * Одним запросом для всех подключённых. Шаги берём с запасом в сутки: у людей разные часовые пояса,
 * точное время сверяет вызывающий. Заодно чистит старые отметки. busy: отправлено, отправляется прямо сейчас или попытки кончились.
 */
export async function findDue(db: D1Database, now: number) {
  const [, steps, demos, sent] = await db.batch([
    db.prepare('DELETE FROM tg_sent WHERE at < ?').bind(now - TELEGRAM.KEEP_MS),
    db
      .prepare(
        `SELECT owner_id, id, next_date, next_time FROM leads
         WHERE next_date BETWEEN ? AND ? AND next_time <> '' AND next_action_owner = 'me'
           AND waiting_since IS NULL AND stage NOT IN ('pause','lost')
           AND owner_id IN (SELECT owner_id FROM tg_links WHERE blocked = 0)
         ORDER BY next_date, next_time`,
      )
      .bind(utcDay(now - MS_PER_DAY), utcDay(now + MS_PER_DAY)),
    db
      .prepare(
        `SELECT o.owner_id, o.site_id, o.at, l.id AS lead_id,
           COALESCE(NULLIF(l.name, ''), s.title, '') AS who, COALESCE(l.phone, '') AS phone
         FROM tg_links t JOIN demo_opens o ON o.owner_id = t.owner_id AND o.at >= MAX(?, t.created)
         LEFT JOIN leads l ON l.id = o.lead_id AND l.owner_id = o.owner_id
         LEFT JOIN sites s ON s.id = o.site_id AND s.owner_id = o.owner_id
         WHERE t.blocked = 0 ORDER BY o.at`,
      )
      .bind(now - NOTIFY.DEMO_FRESH_MS),
    db.prepare('SELECT owner_id, notice_id, at, tries, done FROM tg_sent'),
  ]);
  const busy = new Set(
    ((sent?.results ?? []) as ISentRow[])
      .filter((r) => r.done || r.tries >= NOTIFY.TRIES || r.at > now - RETRY_AFTER_MS)
      .map((r) => sentKey(r.owner_id, r.notice_id)),
  );
  return {
    steps: (steps?.results ?? []) as IStepRow[],
    demos: (demos?.results ?? []) as IDemoRow[],
    busy,
  };
}

/** Занимает уведомление до отправки: два запуска подряд не пришлют его дважды. */
export async function claimNotice(
  db: D1Database,
  ownerId: string,
  noticeId: string,
  now: number,
): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO tg_sent (owner_id, notice_id, at) VALUES (?, ?, ?)
       ON CONFLICT (owner_id, notice_id) DO UPDATE SET tries = tries + 1, at = excluded.at
         WHERE done = 0 AND tries < ? AND at <= excluded.at - ?
       RETURNING tries`,
    )
    .bind(ownerId, noticeId, now, NOTIFY.TRIES, RETRY_AFTER_MS)
    .first<{ tries: number }>();
  return row !== null;
}

export async function noticeDone(db: D1Database, ownerId: string, noticeId: string): Promise<void> {
  await db
    .prepare('UPDATE tg_sent SET done = 1 WHERE owner_id = ? AND notice_id = ?')
    .bind(ownerId, noticeId)
    .run();
}
