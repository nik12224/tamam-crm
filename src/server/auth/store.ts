import { AUTH } from '../config/auth';
import { MS_PER_SECOND } from '../config/time';
import { normalizeSettings, type IUserSettings } from '../domain/userSettings';
import { hashToken, newToken } from './tokens';

/** Всё, что касается людей, сессий и попыток входа. SQL только здесь. */
export interface IUser {
  id: string;
  login: string;
  mustChange: boolean;
  disabled: boolean;
}

interface IUserRow {
  id: string;
  login: string;
  password_hash: string;
  must_change: number;
  disabled: number;
}

const toUser = (r: IUserRow): IUser => ({
  id: r.id,
  login: r.login,
  mustChange: r.must_change === 1,
  disabled: r.disabled === 1,
});

export async function countUsers(db: D1Database): Promise<number> {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
  return Number(row?.n ?? 0);
}

export async function findUserByLogin(
  db: D1Database,
  login: string,
): Promise<(IUser & { passwordHash: string }) | null> {
  const row = await db
    .prepare('SELECT id, login, password_hash, must_change, disabled FROM users WHERE login = ?')
    .bind(login)
    .first<IUserRow>();
  return row ? { ...toUser(row), passwordHash: row.password_hash } : null;
}

export async function findUserById(
  db: D1Database,
  id: string,
): Promise<(IUser & { passwordHash: string }) | null> {
  const row = await db
    .prepare('SELECT id, login, password_hash, must_change, disabled FROM users WHERE id = ?')
    .bind(id)
    .first<IUserRow>();
  return row ? { ...toUser(row), passwordHash: row.password_hash } : null;
}

/**
 * Создаёт человека. Если это самый первый пользователь, все лиды и сайты без владельца
 * (созданные до входа по логинам) переходят к нему: так ваши лиды остаются вашими.
 * Возвращает false, если такой логин уже есть.
 */
export async function createUser(
  db: D1Database,
  user: {
    login: string;
    passwordHash: string;
    mustChange: boolean;
    /** Заполняются при регистрации по ссылке-приглашению. */
    name?: string;
    email?: string;
    contacts?: Record<string, string>;
    inviteId?: string;
  },
  now: number,
): Promise<IUser | null> {
  const id = crypto.randomUUID();
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, login, password_hash, must_change, disabled, created, updated, name, email, contacts, invite_id)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          user.login,
          user.passwordHash,
          user.mustChange ? 1 : 0,
          now,
          now,
          user.name ?? '',
          user.email ?? '',
          JSON.stringify(user.contacts ?? {}),
          user.inviteId ?? '',
        ),
      // Владельца получают только записи без хозяина, и только когда пользователь самый первый.
      db
        .prepare(
          'UPDATE leads SET owner_id = ? WHERE owner_id IS NULL AND (SELECT COUNT(*) FROM users) = 1',
        )
        .bind(id),
      db
        .prepare(
          'UPDATE sites SET owner_id = ? WHERE owner_id IS NULL AND (SELECT COUNT(*) FROM users) = 1',
        )
        .bind(id),
    ]);
  } catch (err) {
    if (/UNIQUE/i.test(String((err as Error)?.message ?? err))) return null;
    throw err;
  }
  return { id, login: user.login, mustChange: user.mustChange, disabled: false };
}

export async function setPassword(
  db: D1Database,
  userId: string,
  passwordHash: string,
  mustChange: boolean,
  now: number,
): Promise<void> {
  await db
    .prepare('UPDATE users SET password_hash = ?, must_change = ?, updated = ? WHERE id = ?')
    .bind(passwordHash, mustChange ? 1 : 0, now, userId)
    .run();
}

export interface ISession {
  id: string;
  user: IUser;
}

/** Новая сессия: токен уходит в cookie, в базе остаётся только его хеш. */
export async function createSession(
  db: D1Database,
  userId: string,
  device: string,
  now: number,
): Promise<string> {
  const token = newToken();
  await db
    .prepare(
      'INSERT INTO sessions (id, user_id, device, created, last_seen, expires) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(
      await hashToken(token),
      userId,
      device.slice(0, AUTH.DEVICE_MAX),
      now,
      now,
      now + AUTH.SESSION_ABSOLUTE_MS,
    )
    .run();
  return token;
}

/**
 * Находит живую сессию по токену из cookie. Просроченная по сроку жизни или по простою
 * удаляется. Отключённый человек сессии не получает.
 */
export async function findSession(
  db: D1Database,
  token: string,
  now: number,
): Promise<ISession | null> {
  if (!token) return null;
  const id = await hashToken(token);
  const row = await db
    .prepare(
      `SELECT s.id AS sid, s.last_seen, s.expires, u.id, u.login, u.password_hash, u.must_change, u.disabled
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .bind(id)
    .first<IUserRow & { sid: string; last_seen: number; expires: number }>();
  if (!row) return null;
  const dead = now >= Number(row.expires) || now - Number(row.last_seen) >= AUTH.SESSION_IDLE_MS;
  if (dead || row.disabled === 1) {
    await db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
    return null;
  }
  if (now - Number(row.last_seen) >= AUTH.TOUCH_EVERY_MS)
    await db.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').bind(now, id).run();
  return { id, user: toUser(row) };
}

export async function deleteSession(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
}

/** Закрывает все сессии человека, кроме указанной (например, текущей после смены пароля). */
export async function deleteUserSessions(
  db: D1Database,
  userId: string,
  exceptId?: string,
): Promise<void> {
  if (exceptId)
    await db
      .prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?')
      .bind(userId, exceptId)
      .run();
  else await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
}

/** Чистит сессии, которые уже не могут быть использованы. */
export async function purgeDeadSessions(db: D1Database, now: number): Promise<void> {
  await db
    .prepare('DELETE FROM sessions WHERE expires <= ? OR last_seen <= ?')
    .bind(now, now - AUTH.SESSION_IDLE_MS)
    .run();
}

// ---- Лимит попыток входа ----

/** Секунды до конца блокировки или 0, если вход разрешён. */
export async function lockedFor(
  db: D1Database,
  keys: readonly string[],
  now: number,
): Promise<number> {
  let wait = 0;
  for (const key of keys) {
    const row = await db
      .prepare('SELECT locked_until FROM login_attempts WHERE key = ?')
      .bind(key)
      .first<{ locked_until: number }>();
    const until = Number(row?.locked_until ?? 0);
    if (until > now) wait = Math.max(wait, Math.ceil((until - now) / MS_PER_SECOND));
  }
  return wait;
}

/** Записывает неудачную попытку. После MAX_FAILS в окне ставит блокировку. */
export async function recordFailure(
  db: D1Database,
  keys: readonly string[],
  now: number,
): Promise<void> {
  for (const key of keys) {
    const row = await db
      .prepare('SELECT fails, first_at FROM login_attempts WHERE key = ?')
      .bind(key)
      .first<{ fails: number; first_at: number }>();
    const fresh = !row || now - Number(row.first_at) > AUTH.FAIL_WINDOW_MS;
    const fails = fresh ? 1 : Number(row.fails) + 1;
    const firstAt = fresh ? now : Number(row?.first_at ?? now);
    const lockedUntil = fails >= AUTH.MAX_FAILS ? now + AUTH.LOCK_MS : 0;
    await db
      .prepare(
        `INSERT INTO login_attempts (key, fails, first_at, locked_until) VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET fails = excluded.fails, first_at = excluded.first_at, locked_until = excluded.locked_until`,
      )
      .bind(key, fails, firstAt, lockedUntil)
      .run();
  }
}

export async function clearFailures(db: D1Database, keys: readonly string[]): Promise<void> {
  for (const key of keys)
    await db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(key).run();
}

/** Настройки человека: помощник, утренняя сводка, напоминания. Недостающее берётся по умолчанию. */
export async function getUserSettings(db: D1Database, userId: string): Promise<IUserSettings> {
  const row = await db
    .prepare('SELECT settings FROM users WHERE id = ?')
    .bind(userId)
    .first<{ settings: string }>();
  let raw: unknown = {};
  try {
    raw = JSON.parse(row?.settings ?? '{}');
  } catch {
    raw = {};
  }
  return normalizeSettings(raw);
}

export async function saveUserSettings(
  db: D1Database,
  userId: string,
  settings: IUserSettings,
): Promise<void> {
  await db
    .prepare('UPDATE users SET settings = ? WHERE id = ?')
    .bind(JSON.stringify(settings), userId)
    .run();
}
