/**
 * REST для нейросетей: /api/ai/*, вход по токену (Authorization: Bearer). Описание: /api/ai/openapi.json.
 * Всё считается от имени хозяина токена, права берутся из токена.
 */
import { Hono } from 'hono';
import { HTTP_STATUS } from '../config/http';
import type { TAiEnv } from '../env';
import { notFound } from '../lib/http';
import {
  addNote,
  addSite,
  changeStage,
  createLeadAi,
  getLead,
  getProfile,
  listLeads,
  listSites,
  setNext,
  suggestNext,
  updateFields,
} from '../services/aiActions';
import { getProgress } from '../services/aiProgress';
import { buildOpenApi } from '../services/aiOpenApi';
import {
  aiCreateSchema,
  aiEditSchema,
  aiListQuery,
  aiNextSchema,
  aiNoteSchema,
  aiSiteCreateSchema,
  aiSiteListQuery,
  aiStageSchema,
} from '../validation/ai';
import { idSchema, parseBody, parseValue } from '../validation/common';
import { aiGuard } from './aiAuth';

const idOf = (v: string) => parseValue(idSchema, v);

export const aiApi = new Hono<TAiEnv>()
  // Описание API открыто: в нём нет данных, а ChatGPT читает его по ссылке без ключа.
  .get('/openapi.json', (c) => c.json(buildOpenApi(new URL(c.req.url).origin)))
  .use('*', aiGuard)

  .get('/ping', (c) =>
    c.json({ ok: true, name: c.var.ai.token.name, permissions: c.var.ai.token.permissions }),
  )

  .get('/leads', async (c) =>
    c.json(await listLeads(c.var.ai, parseValue(aiListQuery, c.req.query()))),
  )

  .get('/profile', async (c) => c.json(await getProfile(c.var.ai)))
  .get('/progress', async (c) => c.json(await getProgress(c.var.ai)))

  .post('/leads', async (c) =>
    c.json(await createLeadAi(c.var.ai, await parseBody(c, aiCreateSchema)), HTTP_STATUS.CREATED),
  )

  .get('/leads/:id', async (c) => c.json(await getLead(c.var.ai, idOf(c.req.param('id')))))

  .patch('/leads/:id', async (c) =>
    c.json(await updateFields(c.var.ai, idOf(c.req.param('id')), await parseBody(c, aiEditSchema))),
  )

  .post('/leads/:id/notes', async (c) => {
    const { text } = await parseBody(c, aiNoteSchema);
    return c.json(await addNote(c.var.ai, idOf(c.req.param('id')), text), HTTP_STATUS.CREATED);
  })

  .post('/leads/:id/stage', async (c) => {
    const { stage } = await parseBody(c, aiStageSchema);
    return c.json(await changeStage(c.var.ai, idOf(c.req.param('id')), stage));
  })

  .post('/leads/:id/suggest-next-step', async (c) =>
    c.json(await suggestNext(c.var.ai, idOf(c.req.param('id')), await parseBody(c, aiNextSchema))),
  )

  .post('/leads/:id/next-step', async (c) =>
    c.json(await setNext(c.var.ai, idOf(c.req.param('id')), await parseBody(c, aiNextSchema))),
  )

  .get('/sites', async (c) =>
    c.json(await listSites(c.var.ai, parseValue(aiSiteListQuery, c.req.query()))),
  )

  .post('/sites', async (c) =>
    c.json(await addSite(c.var.ai, await parseBody(c, aiSiteCreateSchema)), HTTP_STATUS.CREATED),
  )

  .all('*', () => {
    throw notFound();
  });
