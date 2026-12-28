import { Hono } from 'hono';
import type { TAppEnv } from '../../env';
import { historyStamp } from '../../lib/time';
import { saveFunnel } from '../../services/funnel';
import { parseBody } from '../../validation/common';
import { funnelSchema } from '../../validation/funnel';

/** Стадии воронки: каждый видит и меняет только свои. */
export const funnelV2 = new Hono<TAppEnv>()
  .get('/', async (c) => c.json(await c.var.repos.funnel.get()))
  .put('/', async (c) => {
    const input = await parseBody(c, funnelSchema);
    const at = { now: Date.now(), stamp: historyStamp(c.var.tz) };
    return c.json(await saveFunnel(c.var.repos.funnel, input, at));
  });
