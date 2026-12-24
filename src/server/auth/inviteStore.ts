import { HEX_RADIX } from '../config/limits';
import { INVITE } from '../config/invite';
import { MS_PER_DAY } from '../config/time';
import type { IInvite, IPerson } from '../domain/invite';

export type { IInvite, IPerson };

/** Ссылки-приглашения и список людей для владельца CRM. SQL только здесь. */
interface IInviteRow {
  id: string;
  code: string;
  note: string;
  max_uses: number;
  used: number;
  expires: number;
  disabled: number;
  created: number;
}

const COLS = 'id, code, note, max_uses, used, expires, disabled, created';
/** Ссылка работает: не выключена, не истекла, места остались. */
const OPEN = 'disabled = 0 AND used < max_uses AND expires > ?';

const toInvite = (r: IInviteRow): IInvite => ({
  id: r.id,
  code: r.code,
  note: r.note,
  maxUses: Number(r.max_uses),
  used: Number(r.used),
  expires: Number(r.expires),
  disabled: r.disabled === 1,
  created: Number(r.created),
});

const newCode = (): string =>
  [...crypto.getRandomValues(new Uint8Array(INVITE.CODE_BYTES))]
    .map((b) => b.toString(HEX_RADIX).padStart(2, '0'))
    .join('');

/** Владелец CRM: самый первый человек в базе. Только он раздаёт приглашения. */
export async function isOwner(db: D1Database, userId: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT id FROM users ORDER BY created ASC, rowid ASC LIMIT 1')
    .first<{ id: string }>();
  return row?.id === userId;
}

export async function listInvites(db: D1Database, ownerId: string): Promise<IInvite[]> {
  const { results } = await db
    .prepare(`SELECT ${COLS} FROM invites WHERE owner_id = ? ORDER BY created DESC`)
    .bind(ownerId)
    .all<IInviteRow>();
  return results.map(toInvite);
}

export async function countOpenInvites(
  db: D1Database,
  ownerId: string,
  now: number,
): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM invites WHERE owner_id = ? AND ${OPEN}`)
    .bind(ownerId, now)
    .first<{ n: number }>();
  return Number(row?.n ?? 0);
}

export async function createInvite(
  db: D1Database,
  ownerId: string,
  input: { note: string; maxUses: number; days: number },
  now: number,
): Promise<IInvite> {
  const invite: IInvite = {
    id: crypto.randomUUID(),
    code: newCode(),
    note: input.note,
    maxUses: input.maxUses,
    used: 0,
    expires: now + input.days * MS_PER_DAY,
    disabled: false,
    created: now,
  };
  await db
    .prepare(
      'INSERT INTO invites (id, code, owner_id, note, max_uses, used, expires, disabled, created) VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?)',
    )
    .bind(
      invite.id,
      invite.code,
      ownerId,
      invite.note,
      invite.maxUses,
      invite.expires,
      invite.created,
    )
    .run();
  return invite;
}

/** Выключает ссылку: по ней больше никто не зарегистрируется. Уже вошедшие люди остаются. */
export async function disableInvite(db: D1Database, ownerId: string, id: string): Promise<boolean> {
  const res = await db
    .prepare('UPDATE invites SET disabled = 1 WHERE id = ? AND owner_id = ?')
    .bind(id, ownerId)
    .run();
  return res.meta.changes > 0;
}

export async function isInviteOpen(db: D1Database, code: string, now: number): Promise<boolean> {
  const row = await db
    .prepare(`SELECT id FROM invites WHERE code = ? AND ${OPEN}`)
    .bind(code, now)
    .first<{ id: string }>();
  return row !== null;
}

/**
 * Занимает одно место по ссылке. Одним запросом, чтобы двое одновременно не прошли на последнее место.
 * Возвращает id приглашения или null, если ссылка уже не работает.
 */
export async function claimInvite(
  db: D1Database,
  code: string,
  now: number,
): Promise<string | null> {
  const row = await db
    .prepare(`UPDATE invites SET used = used + 1 WHERE code = ? AND ${OPEN} RETURNING id`)
    .bind(code, now)
    .first<{ id: string }>();
  return row?.id ?? null;
}

/** Возвращает место, если человека создать не получилось (логин заняли в ту же секунду). */
export async function releaseInvite(db: D1Database, id: string): Promise<void> {
  await db.prepare('UPDATE invites SET used = used - 1 WHERE id = ? AND used > 0').bind(id).run();
}

export async function emailTaken(db: D1Database, email: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  return row !== null;
}

interface IPersonRow {
  id: string;
  login: string;
  name: string;
  email: string;
  contacts: string;
  created: number;
  disabled: number;
  invite_id: string;
  note: string | null;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Все люди CRM, кроме самого владельца: кто зарегистрировался и как с ним связаться. */
export async function listPeople(db: D1Database, ownerId: string): Promise<IPerson[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.login, u.name, u.email, u.contacts, u.created, u.disabled, u.invite_id, i.note
       FROM users u LEFT JOIN invites i ON i.id = u.invite_id
       WHERE u.id <> ? ORDER BY u.created DESC LIMIT ?`,
    )
    .bind(ownerId, INVITE.PEOPLE_LIMIT)
    .all<IPersonRow>();
  return results.map((r) => {
    let contacts: Record<string, unknown> = {};
    try {
      contacts = JSON.parse(r.contacts || '{}') as Record<string, unknown>;
    } catch {
      contacts = {};
    }
    return {
      id: r.id,
      login: r.login,
      name: r.name,
      email: r.email,
      telegram: str(contacts.telegram),
      instagram: str(contacts.instagram),
      whatsapp: str(contacts.whatsapp),
      created: Number(r.created),
      disabled: r.disabled === 1,
      invite: r.note ?? '',
      byInvite: r.invite_id !== '',
    };
  });
}

/** Закрывает или открывает человеку вход. При закрытии все его устройства выходят сразу. */
export async function setPersonDisabled(
  db: D1Database,
  ownerId: string,
  personId: string,
  disabled: boolean,
  now: number,
): Promise<boolean> {
  if (personId === ownerId) return false;
  const res = await db
    .prepare('UPDATE users SET disabled = ?, updated = ? WHERE id = ?')
    .bind(disabled ? 1 : 0, now, personId)
    .run();
  if (res.meta.changes === 0) return false;
  if (disabled) await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(personId).run();
  return true;
}

/** Можно ли создать этому человеку ссылку сброса пароля: он есть, это не сам владелец, вход не закрыт. */
export async function personForReset(
  db: D1Database,
  ownerId: string,
  personId: string,
): Promise<boolean> {
  if (personId === ownerId) return false;
  const row = await db
    .prepare('SELECT id FROM users WHERE id = ? AND disabled = 0')
    .bind(personId)
    .first<{ id: string }>();
  return row !== null;
}
