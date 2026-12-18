/**
 * API помощника «Совета» на компьютере человека. Вход по ключу помощника (Authorization: Bearer thlp_...),
 * не по cookie. Помощник умеет только: взять задание, вернуть ответ или ошибку. Лидов он не читает.
 */
import { Hono, type MiddlewareHandler } from 'hono';
import { findHelper, touchHelper, type IHelper } from '../auth/helperStore';
import { ADVICE } from '../config/advice';
import { HTTP_STATUS } from '../config/http';
import type { IEnv } from '../env';
import { notFound } from '../lib/http';
import { createD1Repositories } from '../repositories/d1';
import type { IRepositories } from '../repositories/types';
import { cleanAdvice } from '../services/advice';
import { helperErrorSchema, helperResultSchema } from '../validation/advice';
import { idSchema, parseBody, parseValue } from '../validation/common';

type THelperEnv = { Bindings: IEnv; Variables: { helper: IHelper; repos: IRepositories } };

/** Мягкий предел на одного помощника (у каждого сервера свой счётчик). */
const hits = new Map<string, { from: number; n: number }>();
function rateLimited(id: string, now: number): boolean {
  const cur = hits.get(id);
  if (!cur || now - cur.from >= ADVICE.RATE_WINDOW_MS) {
    hits.set(id, { from: now, n: 1 });
    return false;
  }
  cur.n += 1;
  return cur.n > ADVICE.RATE_PER_MINUTE;
}

const helperGuard: MiddlewareHandler<THelperEnv> = async (c, next) => {
  const raw = /^Bearer\s+(\S+)$/i.exec(c.req.header('Authorization') ?? '')?.[1] ?? '';
  const helper = raw ? await findHelper(c.env.DB, raw) : null;
  if (!helper)
    return c.json(
      {
        error: 'unauthorized',
        message:
          'Ключ помощника неверный или отключён. Создайте новый в CRM: Нейросети, Помощник на компьютере.',
      },
      HTTP_STATUS.UNAUTHORIZED,
    );
  const now = Date.now();
  if (rateLimited(helper.id, now))
    return c.json(
      { error: 'rate_limited', message: 'Слишком часто.' },
      HTTP_STATUS.TOO_MANY_REQUESTS,
    );
  await touchHelper(c.env.DB, helper, now);
  c.set('helper', helper);
  c.set('repos', createD1Repositories(c.env.DB, helper.ownerId));
  await next();
};

export const helperApi = new Hono<THelperEnv>()
  .use('*', helperGuard)
  // «Я на связи, есть ли задание?» Пульс и захват задания одним запросом.
  .post('/next', async (c) =>
    c.json({ name: c.var.helper.name, task: await c.var.repos.advice.claimNext(Date.now()) }),
  )
  .post('/tasks/:id/result', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const { text } = await parseBody(c, helperResultSchema);
    if (!(await c.var.repos.advice.finish(id, cleanAdvice(text), Date.now()))) throw notFound();
    return c.json({ ok: true });
  })
  .post('/tasks/:id/error', async (c) => {
    const id = parseValue(idSchema, c.req.param('id'));
    const { message } = await parseBody(c, helperErrorSchema);
    const ok = await c.var.repos.advice.fail(id, message.slice(0, ADVICE.ERROR_MAX), Date.now());
    if (!ok) throw notFound();
    return c.json({ ok: true });
  });
