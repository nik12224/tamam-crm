/** MCP-сервер: POST /mcp (ключ в заголовке) и POST /mcp/:token (ключ в ссылке, для подключения одной ссылкой). */
import { Hono } from 'hono';
import { HTTP_STATUS } from '../config/http';
import type { TAiEnv } from '../env';
import { MCP_PARSE_ERROR, handleRpc } from '../services/aiMcp';
import { MAX_BODY } from '../validation/common';
import { aiGuard } from './aiAuth';

const ACCEPTED = 202;

async function serve(c: Parameters<typeof aiGuard>[0]) {
  if (Number(c.req.header('content-length') ?? 0) > MAX_BODY)
    return c.json({ error: 'too_large' }, HTTP_STATUS.PAYLOAD_TOO_LARGE);
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(MCP_PARSE_ERROR, HTTP_STATUS.BAD_REQUEST);
  }
  const ai = c.get('ai');
  const batch = Array.isArray(body);
  const replies: object[] = [];
  for (const m of batch ? (body as unknown[]) : [body]) {
    const r = await handleRpc(ai, (m ?? {}) as Parameters<typeof handleRpc>[1]);
    if (r) replies.push(r);
  }
  if (!replies.length) return c.body(null, ACCEPTED);
  return c.json(batch ? replies : replies[0]);
}

export const mcpApi = new Hono<TAiEnv>()
  .use('*', aiGuard)
  .post('/', serve)
  .post('/:token', serve)
  // Потоковый режим не нужен: сервер отвечает сразу.
  .all('*', (c) => c.json({ error: 'method_not_allowed' }, HTTP_STATUS.METHOD_NOT_ALLOWED));
