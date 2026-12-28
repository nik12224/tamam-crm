import { AUTH } from '../config/auth';
import { TELEGRAM } from '../config/telegram';
import { normalizeSettings, type IUserSettings } from '../domain/userSettings';
import { hashToken, newToken } from './tokens';

/** Бот Telegram: чей Telegram подключён, одноразовые коды, черновики. SQL только здесь. */
export interface ITelegramLink {
  ownerId: string;
  login: string;
  tgUserId: number;
  name: string;
  username: string;
  /** Чего ждём следующим сообщением («Свой вариант»), пусто: ничего. */
  waiting: string;
  /** Адрес, который уже стоит на кнопке «CRM» в боте. */
  menuUrl: string;
  /** Человек остановил бота в Telegram: сам бот ему больше не пишет. */
  blocked: boolean;
  /** Настройки без логотипа и профиля: здесь они не нужны. */
  settings: IUserSettings;
  created: number;
}

interface ILinkRow {
  owner_id: string;
  login: string;
  tg_user_id: number;
  name: string;
  username: string;
  waiting: string;
  waiting_at: number;
  menu_url: string;
  blocked: number;
  settings: string;
  created: number;
}

const LINK_SQL = `SELECT l.owner_id, u.login, l.tg_user_id, l.name, l.username, l.waiting, l.waiting_at, l.menu_url, l.blocked, l.created,
    CASE WHEN json_valid(u.settings) THEN json_remove(u.settings, '$.brandLogo', '$.profile') ELSE '{}' END AS settings
  FROM tg_links l JOIN users u ON u.id = l.owner_id WHERE u.disabled = 0`;

const toLink = (r: ILinkRow, now: number): ITelegramLink => ({
  ownerId: r.owner_id,
  login: r.login,
  tgUserId: Number(r.tg_user_id),
  name: r.name,
  username: r.username,
  waiting: now - Number(r.waiting_at) < TELEGRAM.WAIT_MS ? r.waiting : '',
  menuUrl: r.menu_url,
  blocked: r.blocked === 1,
  settings: normalizeSettings(JSON.parse(r.settings)),
  created: Number(r.created),
});

/** Кто в CRM стоит за этим Telegram. Отключённые владельцем люди не проходят. */
export async function findLink(
  db: D1Database,
  tgUserId: number,
  now: number,
): Promise<ITelegramLink | null> {
  const row = await db.prepare(`${LINK_SQL} AND l.tg_user_id = ?`).bind(tgUserId).first<ILinkRow>();
  return row ? toLink(row, now) : null;
}

export async function linkOfOwner(
  db: D1Database,
  ownerId: string,
  now: number,
): Promise<ITelegramLink | null> {
  const row = await db.prepare(`${LINK_SQL} AND l.owner_id = ?`).bind(ownerId).first<ILinkRow>();
  return row ? toLink(row, now) : null;
}

/** Все, кому бот может написать сам. */
export async function listLinks(db: D1Database, now: number): Promise<ITelegramLink[]> {
  const { results } = await db.prepare(`${LINK_SQL} AND l.blocked = 0`).all<ILinkRow>();
  return results.map((r) => toLink(r, now));
}

export async function setBlocked(db: D1Database, ownerId: string, blocked: boolean): Promise<void> {
  await db
    .prepare('UPDATE tg_links SET blocked = ? WHERE owner_id = ?')
    .bind(blocked ? 1 : 0, ownerId)
    .run();
}

/** Новый код привязки. Прежние коды этого человека и все просроченные гаснут. */
export async function createLinkCode(
  db: D1Database,
  ownerId: string,
  now: number,
): Promise<string> {
  const code = newToken().slice(0, TELEGRAM.CODE_LENGTH);
  await db.batch([
    db.prepare('DELETE FROM tg_codes WHERE owner_id = ? OR expires <= ?').bind(ownerId, now),
    db
      .prepare('INSERT INTO tg_codes (code_hash, owner_id, expires) VALUES (?, ?, ?)')
      .bind(await hashToken(code), ownerId, now + TELEGRAM.CODE_MS),
  ]);
  return code;
}

/** Логин человека, который создал код: показываем до подключения. */
export async function codeLogin(db: D1Database, code: string, now: number): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT u.login FROM tg_codes c JOIN users u ON u.id = c.owner_id
       WHERE c.code_hash = ? AND c.expires > ? AND u.disabled = 0`,
    )
    .bind(await hashToken(code), now)
    .first<{ login: string }>();
  return row?.login ?? null;
}

/** Подключает Telegram. Код сгорает одной операцией, поэтому второе нажатие ничего не сделает. */
export async function redeemLinkCode(
  db: D1Database,
  code: string,
  tg: { id: number; name: string; username: string },
  now: number,
): Promise<boolean> {
  const row = await db
    .prepare('DELETE FROM tg_codes WHERE code_hash = ? AND expires > ? RETURNING owner_id')
    .bind(await hashToken(code), now)
    .first<{ owner_id: string }>();
  if (!row) return false;
  await db.batch([
    // прежний Telegram этого человека и прежний хозяин этого Telegram из CRM выходят
    db
      .prepare(
        `DELETE FROM sessions WHERE device = ? AND user_id IN
         (SELECT owner_id FROM tg_links WHERE owner_id = ? OR tg_user_id = ?)`,
      )
      .bind(AUTH.TG_DEVICE, row.owner_id, tg.id),
    // один Telegram на человека и один человек на Telegram
    db
      .prepare('DELETE FROM tg_links WHERE owner_id = ? OR tg_user_id = ?')
      .bind(row.owner_id, tg.id),
    db
      .prepare(
        'INSERT INTO tg_links (owner_id, tg_user_id, name, username, created) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(row.owner_id, tg.id, tg.name, tg.username, now),
  ]);
  return true;
}

/** Отключает Telegram: бот больше не отвечает, а CRM, открытая внутри Telegram, выходит. */
export async function unlinkTelegram(db: D1Database, ownerId: string): Promise<void> {
  await db.batch([
    ...['tg_links', 'tg_codes', 'tg_drafts'].map((table) =>
      db.prepare(`DELETE FROM ${table} WHERE owner_id = ?`).bind(ownerId),
    ),
    db
      .prepare('DELETE FROM sessions WHERE user_id = ? AND device = ?')
      .bind(ownerId, AUTH.TG_DEVICE),
  ]);
}

export async function saveMenuUrl(db: D1Database, ownerId: string, url: string): Promise<void> {
  await db.prepare('UPDATE tg_links SET menu_url = ? WHERE owner_id = ?').bind(url, ownerId).run();
}

export async function setWaiting(
  db: D1Database,
  ownerId: string,
  waiting: string,
  now: number,
): Promise<void> {
  await db
    .prepare('UPDATE tg_links SET waiting = ?, waiting_at = ? WHERE owner_id = ?')
    .bind(waiting, now, ownerId)
    .run();
}

/**
 * Telegram может прислать одно и то же дважды: номер события пишем до работы.
 * Возвращает false, если такое событие уже было. Заодно чистит старое.
 */
export async function claimUpdate(db: D1Database, updateId: number, now: number): Promise<boolean> {
  const res = await db
    .prepare('INSERT OR IGNORE INTO tg_updates (update_id, at) VALUES (?, ?)')
    .bind(updateId, now)
    .run();
  if (!res.meta.changes) return false;
  await db.batch(
    ['DELETE FROM tg_updates WHERE at < ?', 'DELETE FROM tg_drafts WHERE created < ?'].map((sql) =>
      db.prepare(sql).bind(now - TELEGRAM.KEEP_MS),
    ),
  );
  return true;
}

export type TDraftKind = 'lead' | 'list' | 'step';

export async function putDraft(
  db: D1Database,
  ownerId: string,
  kind: TDraftKind,
  data: unknown,
  now: number,
): Promise<string> {
  const id = newToken().slice(0, TELEGRAM.DRAFT_ID_LENGTH);
  await db
    .prepare('INSERT INTO tg_drafts (id, owner_id, kind, data, created) VALUES (?, ?, ?, ?, ?)')
    .bind(id, ownerId, kind, JSON.stringify(data), now)
    .run();
  return id;
}

export async function getDraft<T>(
  db: D1Database,
  ownerId: string,
  kind: TDraftKind,
  id: string,
): Promise<T | null> {
  const row = await db
    .prepare('SELECT data FROM tg_drafts WHERE id = ? AND owner_id = ? AND kind = ?')
    .bind(id, ownerId, kind)
    .first<{ data: string }>();
  return row ? (JSON.parse(row.data) as T) : null;
}

export async function saveDraft(
  db: D1Database,
  ownerId: string,
  id: string,
  data: unknown,
): Promise<void> {
  await db
    .prepare('UPDATE tg_drafts SET data = ? WHERE id = ? AND owner_id = ?')
    .bind(JSON.stringify(data), id, ownerId)
    .run();
}

/** Забирает черновик насовсем: из двух одновременных нажатий сработает одно. */
export async function takeDraft<T>(
  db: D1Database,
  ownerId: string,
  kind: TDraftKind,
  id: string,
): Promise<T | null> {
  const row = await db
    .prepare('DELETE FROM tg_drafts WHERE id = ? AND owner_id = ? AND kind = ? RETURNING data')
    .bind(id, ownerId, kind)
    .first<{ data: string }>();
  return row ? (JSON.parse(row.data) as T) : null;
}
