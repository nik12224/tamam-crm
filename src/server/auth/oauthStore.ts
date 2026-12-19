import { AI, AI_PRESETS, type TAiKind } from '../config/ai';
import { OAUTH, type TOauthLevel } from '../config/oauth';
import { createAiToken, type IAiToken } from './aiStore';
import { hashToken, newToken } from './tokens';

/** Вход нейросети по кнопке «Разрешить». SQL только здесь. */
export interface IOauthClient {
  id: string;
  name: string;
  redirectUris: string[];
}

export interface IOauthCode {
  clientId: string;
  ownerId: string;
  redirectUri: string;
  challenge: string;
  level: TOauthLevel;
}

export interface IIssued {
  accessToken: string;
  refreshToken: string;
  record: IAiToken;
}

const parseUris = (raw: string): string[] => {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

const isLevel = (v: string): v is TOauthLevel => v === 'viewer' || v === 'helper' || v === 'full';

/** Программа (например, Claude) регистрируется сама и получает свой номер. Секрета у неё нет: защищает PKCE. */
export async function registerClient(
  db: D1Database,
  input: { name: string; redirectUris: string[] },
  now: number,
): Promise<IOauthClient> {
  const id = `tcrc_${newToken()}`;
  // старые регистрации, по которым так и не дали доступ, больше не нужны
  await db
    .prepare(
      `DELETE FROM oauth_clients WHERE created < ? AND id NOT IN (SELECT client_id FROM oauth_refresh)`,
    )
    .bind(now - OAUTH.CLIENT_KEEP_MS)
    .run();
  await db
    .prepare('INSERT INTO oauth_clients (id, name, redirect_uris, created) VALUES (?,?,?,?)')
    .bind(id, input.name, JSON.stringify(input.redirectUris), now)
    .run();
  return { id, name: input.name, redirectUris: input.redirectUris };
}

export async function findClient(db: D1Database, id: string): Promise<IOauthClient | null> {
  const row = await db
    .prepare('SELECT id, name, redirect_uris FROM oauth_clients WHERE id = ?')
    .bind(id)
    .first<{ id: string; name: string; redirect_uris: string }>();
  return row ? { id: row.id, name: row.name, redirectUris: parseUris(row.redirect_uris) } : null;
}

/** Одноразовый код после «Разрешить». В базе только хеш, живёт 10 минут. */
export async function createCode(db: D1Database, code: IOauthCode, now: number): Promise<string> {
  const raw = newToken();
  await db.prepare('DELETE FROM oauth_codes WHERE expires < ?').bind(now).run();
  await db
    .prepare(
      'INSERT INTO oauth_codes (code_hash, client_id, owner_id, redirect_uri, challenge, level, expires) VALUES (?,?,?,?,?,?,?)',
    )
    .bind(
      await hashToken(raw),
      code.clientId,
      code.ownerId,
      code.redirectUri,
      code.challenge,
      code.level,
      now + OAUTH.CODE_TTL_MS,
    )
    .run();
  return raw;
}

/** Забирает код один раз: второй обмен того же кода не пройдёт, даже если запросы пришли одновременно. */
export async function takeCode(
  db: D1Database,
  raw: string,
  now: number,
): Promise<IOauthCode | null> {
  const row = await db
    .prepare(
      `UPDATE oauth_codes SET used = 1 WHERE code_hash = ? AND used = 0 AND expires >= ?
       RETURNING client_id, owner_id, redirect_uri, challenge, level`,
    )
    .bind(await hashToken(raw), now)
    .first<{
      client_id: string;
      owner_id: string;
      redirect_uri: string;
      challenge: string;
      level: string;
    }>();
  if (!row || !isLevel(row.level)) return null;
  return {
    clientId: row.client_id,
    ownerId: row.owner_id,
    redirectUri: row.redirect_uri,
    challenge: row.challenge,
    level: row.level,
  };
}

const kindOf = (name: string): TAiKind =>
  /claude/i.test(name) ? 'claude' : /chatgpt|openai/i.test(name) ? 'chatgpt' : 'other';

/**
 * Выдаёт программе обычный ключ нейросети (виден в «Подключённых нейросетях», отключается там же)
 * и ключ продления к нему.
 */
export async function issueTokens(
  db: D1Database,
  input: { client: IOauthClient; ownerId: string; level: TOauthLevel },
  now: number,
): Promise<IIssued> {
  const name = (input.client.name || 'Нейросеть').slice(0, OAUTH.NAME_MAX);
  const { token, record } = await createAiToken(
    db,
    {
      ownerId: input.ownerId,
      name,
      kind: kindOf(name),
      permissions: AI_PRESETS[input.level],
    },
    now,
  );
  const refresh = `${OAUTH.REFRESH_PREFIX}${newToken()}`;
  await db
    .prepare(
      'INSERT INTO oauth_refresh (token_hash, ai_token_id, client_id, owner_id, created) VALUES (?,?,?,?,?)',
    )
    .bind(await hashToken(refresh), record.id, input.client.id, input.ownerId, now)
    .run();
  return { accessToken: token, refreshToken: refresh, record };
}

/**
 * Продление: меняет и ключ доступа, и ключ продления (старые сразу перестают работать).
 * Не проходит, если нейросеть отключили в CRM, человек отключён или программа чужая.
 */
export async function rotateTokens(
  db: D1Database,
  input: { refreshToken: string; clientId: string },
): Promise<{ accessToken: string; refreshToken: string } | null> {
  if (!input.refreshToken.startsWith(OAUTH.REFRESH_PREFIX)) return null;
  const oldHash = await hashToken(input.refreshToken);
  const row = await db
    .prepare(
      `SELECT r.ai_token_id FROM oauth_refresh r
       JOIN ai_tokens t ON t.id = r.ai_token_id
       JOIN users u ON u.id = r.owner_id
       WHERE r.token_hash = ? AND r.client_id = ? AND t.revoked = 0 AND u.disabled = 0`,
    )
    .bind(oldHash, input.clientId)
    .first<{ ai_token_id: string }>();
  if (!row) return null;
  const accessToken = `${AI.TOKEN_PREFIX}${newToken()}`;
  const refreshToken = `${OAUTH.REFRESH_PREFIX}${newToken()}`;
  const newHash = await hashToken(refreshToken);
  // одна транзакция: ключ доступа меняется, только если ключ продления сменился именно этим запросом
  const [moved] = await db.batch([
    db
      .prepare('UPDATE oauth_refresh SET token_hash = ? WHERE token_hash = ?')
      .bind(newHash, oldHash),
    db
      .prepare(
        `UPDATE ai_tokens SET token_hash = ? WHERE id = ? AND revoked = 0
         AND EXISTS (SELECT 1 FROM oauth_refresh WHERE token_hash = ? AND ai_token_id = ai_tokens.id)`,
      )
      .bind(await hashToken(accessToken), row.ai_token_id, newHash),
  ]);
  // два одновременных продления: второе опоздало и ничего не получает
  if ((moved?.meta?.changes ?? 0) === 0) return null;
  return { accessToken, refreshToken };
}
