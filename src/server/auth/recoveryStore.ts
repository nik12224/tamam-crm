import { RECOVERY } from '../config/recovery';
import { sameString } from './session';
import { hashToken, newToken } from './tokens';

/**
 * Восстановление пароля без почты. SQL только здесь.
 * Код восстановления знает только человек, в базе лежит его хеш. Ссылку сброса создаёт владелец CRM.
 */

/** Новый код вида ABCD-EFGH-JKLM-NPQR. Байт режется до 5 бит: все знаки равновероятны. */
export function newRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(RECOVERY.CODE_LENGTH));
  const chars = [...bytes].map((b) => RECOVERY.ALPHABET[b % RECOVERY.ALPHABET.length] ?? '');
  const groups: string[] = [];
  for (let i = 0; i < chars.length; i += RECOVERY.GROUP)
    groups.push(chars.slice(i, i + RECOVERY.GROUP).join(''));
  return groups.join('-');
}

/** Человек может ввести код с пробелами, без дефисов и строчными буквами: сравниваем одно и то же. */
export const normalizeRecoveryCode = (input: string): string =>
  input.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Создаёт человеку новый код (старый перестаёт работать) и возвращает его: показать можно один раз. */
export async function setRecoveryCode(
  db: D1Database,
  userId: string,
  now: number,
): Promise<string> {
  const code = newRecoveryCode();
  await db
    .prepare('UPDATE users SET recovery_hash = ?, recovery_created = ? WHERE id = ?')
    .bind(await hashToken(normalizeRecoveryCode(code)), now, userId)
    .run();
  return code;
}

/** Когда создан код восстановления. 0: кода нет. */
export async function recoveryCreated(db: D1Database, userId: string): Promise<number> {
  const row = await db
    .prepare('SELECT recovery_hash, recovery_created FROM users WHERE id = ?')
    .bind(userId)
    .first<{ recovery_hash: string; recovery_created: number }>();
  return row?.recovery_hash ? Number(row.recovery_created) : 0;
}

/** Подходит ли код этому человеку. Без кода в базе не подходит ничего. */
export async function checkRecoveryCode(
  db: D1Database,
  userId: string,
  input: string,
): Promise<boolean> {
  const given = await hashToken(normalizeRecoveryCode(input));
  const row = await db
    .prepare('SELECT recovery_hash FROM users WHERE id = ?')
    .bind(userId)
    .first<{ recovery_hash: string }>();
  const stored = row?.recovery_hash ?? '';
  return stored !== '' && sameString(given, stored);
}

/**
 * Одноразовая ссылка сброса для человека. Прежние его ссылки и все просроченные удаляются:
 * работает только последняя. Токен возвращается один раз, в базе его хеш.
 */
export async function createReset(
  db: D1Database,
  userId: string,
  now: number,
): Promise<{ token: string; expires: number }> {
  const token = newToken();
  const expires = now + RECOVERY.RESET_TTL_MS;
  await db.batch([
    db.prepare('DELETE FROM password_resets WHERE user_id = ? OR expires <= ?').bind(userId, now),
    db
      .prepare('INSERT INTO password_resets (id, user_id, created, expires) VALUES (?, ?, ?, ?)')
      .bind(await hashToken(token), userId, now, expires),
  ]);
  return { token, expires };
}

/** Чья это ссылка. null: ссылки нет, она просрочена или человеку закрыт вход. */
export async function findReset(
  db: D1Database,
  token: string,
  now: number,
): Promise<{ userId: string; login: string } | null> {
  const row = await db
    .prepare(
      `SELECT u.id, u.login FROM password_resets r JOIN users u ON u.id = r.user_id
       WHERE r.id = ? AND r.expires > ? AND u.disabled = 0`,
    )
    .bind(await hashToken(token), now)
    .first<{ id: string; login: string }>();
  return row ? { userId: row.id, login: row.login } : null;
}

/** Гасит ссылку одним запросом: двое одновременно по одной ссылке не пройдут. Возвращает id человека. */
export async function consumeReset(
  db: D1Database,
  token: string,
  now: number,
): Promise<string | null> {
  const row = await db
    .prepare('DELETE FROM password_resets WHERE id = ? AND expires > ? RETURNING user_id')
    .bind(await hashToken(token), now)
    .first<{ user_id: string }>();
  return row?.user_id ?? null;
}
