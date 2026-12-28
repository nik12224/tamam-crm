import { Hono, type Context } from 'hono';
import {
  ALL_FILES_BYTES,
  base64Length,
  DEFAULT_REMIND_DAYS,
  FILE_PART_BYTES,
  MAX_FILE_BYTES,
  OWNER_FILES_BYTES,
  partCount,
} from '../../config/extras';
import { HTTP_STATUS } from '../../config/http';
import { MS_PER_HOUR } from '../../config/time';
import {
  nextDue,
  type IAccess,
  type IProjectFile,
  type IRenewal,
} from '../../domain/projectExtras';
import type { TAppEnv } from '../../env';
import { HttpError, notFound } from '../../lib/http';
import { historyStamp, isoDay } from '../../lib/time';
import { isVaultReady, seal, unseal } from '../../lib/vault';
import type { IHistoryNote } from '../../repositories/types';
import { idSchema, parseBody, parseValue } from '../../validation/common';
import {
  accessCreateSchema,
  accessPatchSchema,
  fileRenameSchema,
  linkCreateSchema,
  partSchema,
  renewalCreateSchema,
  renewalPatchSchema,
  uploadCreateSchema,
} from '../../validation/extras';

type TContext = Context<TAppEnv>;

const note = (c: TContext, text: string): IHistoryNote => ({
  text,
  stamp: historyStamp(c.var.tz),
  now: Date.now(),
});
const paramId = (c: TContext): string => parseValue(idSchema, c.req.param('id'));

async function mustProject(c: TContext, id: string | null | undefined): Promise<void> {
  if (id && !(await c.var.repos.projects.get(id))) throw notFound();
}
async function mustAccess(c: TContext) {
  const found = await c.var.repos.extras.getAccess(paramId(c));
  if (!found) throw notFound();
  return found;
}
async function mustRenewal(c: TContext): Promise<IRenewal> {
  const found = await c.var.repos.extras.getRenewal(paramId(c));
  if (!found) throw notFound();
  return found;
}
async function mustFile(c: TContext) {
  const found = await c.var.repos.extras.getFile(paramId(c));
  if (!found) throw notFound();
  return found;
}

/** Пароль привязан к владельцу и к своей записи (см. lib/vault). */
const binding = (c: TContext, accessId: string): string => `${c.var.user.id}:${accessId}`;
const sealPassword = async (c: TContext, id: string, password: string): Promise<string> =>
  password ? seal(c.env.VAULT_KEY, password, binding(c, id)) : '';

/** Всё для вкладок проектов одним запросом. Паролей здесь нет. */
export const extrasV2 = new Hono<TAppEnv>().get('/', async (c) =>
  c.json({ ...(await c.var.repos.extras.all()), vault: isVaultReady(c.env.VAULT_KEY) }),
);

/** Доступы: пароль только принимаем и шифруем, отдаёт его один reveal с записью в историю. */
export const accessesV2 = new Hono<TAppEnv>()
  .post('/', async (c) => {
    const { password = '', ...input } = await parseBody(c, accessCreateSchema);
    await mustProject(c, input.projectId);
    const access: IAccess = {
      id: crypto.randomUUID(),
      projectId: input.projectId,
      title: input.title,
      url: input.url ?? '',
      login: input.login ?? '',
      hasPassword: password !== '',
      created: Date.now(),
    };
    const sealed = await sealPassword(c, access.id, password);
    await c.var.repos.extras.saveAccess(
      access,
      sealed,
      note(c, `Добавлен доступ: ${access.title}`),
    );
    return c.json({ access }, HTTP_STATUS.CREATED);
  })

  .patch('/:id', async (c) => {
    const { password, ...patch } = await parseBody(c, accessPatchSchema);
    const { access: old, sealed: oldSealed } = await mustAccess(c);
    const sealed = password === undefined ? oldSealed : await sealPassword(c, old.id, password);
    const access: IAccess = { ...old, ...patch, hasPassword: sealed !== '' };
    const text =
      password === undefined
        ? `Доступ изменён: ${access.title}`
        : `Доступ изменён, пароль новый: ${access.title}`;
    await c.var.repos.extras.saveAccess(access, sealed, note(c, text));
    return c.json({ access });
  })

  .delete('/:id', async (c) => {
    const { access } = await mustAccess(c);
    await c.var.repos.extras.deleteAccess(access, note(c, `Доступ удалён: ${access.title}`));
    return c.json({ ok: true });
  })

  .post('/:id/reveal', async (c) => {
    const { access, sealed } = await mustAccess(c);
    if (!sealed) throw notFound();
    const password = await unseal(c.env.VAULT_KEY, sealed, binding(c, access.id));
    // сначала запись о просмотре, потом пароль: просмотра без следа не бывает
    await c.var.repos.extras.logView(
      access.projectId,
      note(c, `Пароль просмотрен: ${access.title}`),
    );
    return c.json({ password });
  });

const dayMonthYear = (iso: string): string => iso.split('-').reverse().join('.');

/** Продления: домен, хостинг, тариф. Без проекта: своя подписка. */
export const renewalsV2 = new Hono<TAppEnv>()
  .post('/', async (c) => {
    const input = await parseBody(c, renewalCreateSchema);
    await mustProject(c, input.projectId);
    const renewal: IRenewal = {
      id: crypto.randomUUID(),
      projectId: input.projectId ?? null,
      title: input.title,
      due: input.due,
      amount: input.amount ?? 0,
      payer: input.payer ?? 'client',
      period: input.period ?? 'year',
      remindDays: input.remindDays ?? DEFAULT_REMIND_DAYS,
      created: Date.now(),
    };
    const text = `Добавлено продление: ${renewal.title}, до ${dayMonthYear(renewal.due)}`;
    await c.var.repos.extras.saveRenewal(renewal, note(c, text));
    return c.json({ renewal }, HTTP_STATUS.CREATED);
  })

  .patch('/:id', async (c) => {
    const patch = await parseBody(c, renewalPatchSchema);
    const old = await mustRenewal(c);
    await mustProject(c, patch.projectId);
    const renewal: IRenewal = { ...old, ...patch };
    const text = `Продление изменено: ${renewal.title}, до ${dayMonthYear(renewal.due)}`;
    await c.var.repos.extras.saveRenewal(renewal, note(c, text));
    return c.json({ renewal });
  })

  .delete('/:id', async (c) => {
    const r = await mustRenewal(c);
    await c.var.repos.extras.deleteRenewal(r, note(c, `Продление удалено: ${r.title}`));
    return c.json({ ok: true });
  })

  .post('/:id/renew', async (c) => {
    const old = await mustRenewal(c);
    const due = nextDue(old.due, old.period, isoDay(c.var.tz, Date.now()));
    const renewal: IRenewal = { ...old, due };
    const text = `Продлено: ${renewal.title}, до ${dayMonthYear(due)}`;
    await c.var.repos.extras.saveRenewal(renewal, note(c, text));
    return c.json({ renewal });
  });

const tooBig = (code: string) => new HttpError(HTTP_STATUS.PAYLOAD_TOO_LARGE, code);

/**
 * Файлы проекта. Ссылка (Google Диск) пишется сразу. Файл с устройства идёт частями в base64:
 * сначала /upload, потом PUT каждой части, после последней он появляется в списке. Содержимое
 * отдаём только частями и текстом: загруженная страница не откроется на адресе CRM.
 */
export const filesV2 = new Hono<TAppEnv>()
  .post('/', async (c) => {
    const input = await parseBody(c, linkCreateSchema);
    await mustProject(c, input.projectId);
    const file: IProjectFile = {
      ...input,
      id: crypto.randomUUID(),
      mime: '',
      size: 0,
      created: Date.now(),
    };
    await c.var.repos.extras.addFile(file, true, note(c, `Добавлена ссылка: ${file.title}`));
    return c.json({ file }, HTTP_STATUS.CREATED);
  })

  .post('/upload', async (c) => {
    const input = await parseBody(c, uploadCreateSchema);
    if (input.size > MAX_FILE_BYTES) throw tooBig('file_too_big');
    await mustProject(c, input.projectId);
    const { extras } = c.var.repos;
    const now = Date.now();
    await extras.dropUnfinished(now - MS_PER_HOUR);
    const used = await extras.filesUsed();
    if (used.own + input.size > OWNER_FILES_BYTES || used.all + input.size > ALL_FILES_BYTES)
      throw tooBig('files_full');
    const file: IProjectFile = { ...input, id: crypto.randomUUID(), url: '', created: now };
    await extras.addFile(file, false, null);
    return c.json({ file }, HTTP_STATUS.CREATED);
  })

  .put('/:id/parts/:pos', async (c) => {
    const pos = parseValue(partSchema, c.req.param('pos'));
    if (Number(c.req.header('content-length') ?? 0) > base64Length(FILE_PART_BYTES))
      throw tooBig('too_large');
    const file = await mustFile(c);
    const total = partCount(file.size);
    if (file.ready || pos >= total) throw new HttpError(HTTP_STATUS.CONFLICT, 'file_closed');
    const bytes = pos === total - 1 ? file.size - pos * FILE_PART_BYTES : FILE_PART_BYTES;
    const data = await c.req.text();
    if (data.length !== base64Length(bytes))
      throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'bad_part');
    const saved = await c.var.repos.extras.putPart(file.id, pos, data);
    const ready = saved === total;
    if (ready) await c.var.repos.extras.finishFile(file, note(c, `Добавлен файл: ${file.title}`));
    return c.json({ ready });
  })

  .get('/:id/parts/:pos', async (c) => {
    const data = await c.var.repos.extras.getPart(
      paramId(c),
      parseValue(partSchema, c.req.param('pos')),
    );
    if (data === null) throw notFound();
    c.header('X-Content-Type-Options', 'nosniff');
    return c.text(data);
  })

  .patch('/:id', async (c) => {
    const { title } = await parseBody(c, fileRenameSchema);
    const { ready: _ready, ...file } = await mustFile(c);
    await c.var.repos.extras.renameFile(file.id, title);
    return c.json({ file: { ...file, title } });
  })

  .delete('/:id', async (c) => {
    const file = await mustFile(c);
    const what = file.url ? 'Ссылка удалена' : 'Файл удалён';
    await c.var.repos.extras.deleteFile(file, note(c, `${what}: ${file.title}`));
    return c.json({ ok: true });
  });
