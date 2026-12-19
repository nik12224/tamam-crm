import type { MiddlewareHandler } from 'hono';
import { findAiToken, touchAiToken } from '../auth/aiStore';
import { AI } from '../config/ai';
import { HTTP_STATUS } from '../config/http';
import { DEFAULT_TZ } from '../lib/time';
import { createD1Repositories } from '../repositories/d1';
import type { TAiEnv } from '../env';

/** Счётчик запросов по токену. На каждом сервере свой, поэтому это мягкий предел, а не точный. */
const hits = new Map<string, { from: number; n: number }>();

function rateLimited(id: string, now: number): boolean {
  const cur = hits.get(id);
  if (!cur || now - cur.from >= AI.RATE_WINDOW_MS) {
    hits.set(id, { from: now, n: 1 });
    return false;
  }
  cur.n += 1;
  return cur.n > AI.RATE_PER_MINUTE;
}

const bearer = (header: string | undefined): string =>
  /^Bearer\s+(\S+)$/i.exec(header ?? '')?.[1] ?? '';

/**
 * Пускает по токену нейросети: заголовок Authorization: Bearer ... или токен в адресе (/mcp/:token).
 * После входа все данные запроса принадлежат хозяину токена.
 */
export const aiGuard: MiddlewareHandler<TAiEnv> = async (c, next) => {
  const raw = /^\/mcp\/([^/]+)$/.exec(c.req.path)?.[1] ?? bearer(c.req.header('Authorization'));
  const token = raw ? await findAiToken(c.env.DB, raw) : null;
  if (!token) {
    // MCP-клиент по этой подсказке сам откроет страницу «Разрешить» (RFC 9728)
    if (c.req.path.startsWith('/mcp'))
      c.header(
        'WWW-Authenticate',
        `Bearer resource_metadata="${new URL(c.req.url).origin}/.well-known/oauth-protected-resource/mcp"`,
      );
    return c.json(
      {
        error: 'unauthorized',
        message: 'Нужен вход. Подключите нейросеть заново: в CRM раздел «Нейросети».',
      },
      HTTP_STATUS.UNAUTHORIZED,
    );
  }
  const now = Date.now();
  if (rateLimited(token.id, now)) {
    return c.json(
      { error: 'rate_limited', message: 'Слишком часто. Подождите минуту.' },
      HTTP_STATUS.TOO_MANY_REQUESTS,
    );
  }
  await touchAiToken(c.env.DB, token, now);
  c.set('ai', {
    db: c.env.DB,
    repos: createD1Repositories(c.env.DB, token.ownerId),
    tz: c.env.CRM_TZ || DEFAULT_TZ,
    token,
  });
  await next();
};
