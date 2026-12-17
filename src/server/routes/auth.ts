import { Hono } from 'hono';
import { DUMMY_HASH, hashPassword, passwordProblem, verifyPassword } from '../auth/password';
import {
  clearFailures,
  countUsers,
  createSession,
  createUser,
  deleteSession,
  deleteUserSessions,
  findSession,
  findUserById,
  findUserByLogin,
  getUserSettings,
  lockedFor,
  purgeDeadSessions,
  recordFailure,
  saveUserSettings,
  setPassword,
} from '../auth/store';
import { listNoticeState, markNotices } from '../auth/noticeState';
import { clearSessionCookie, readCookie, sameString, sessionCookie } from '../auth/session';
import { AUTH, LOGIN_PATTERN } from '../config/auth';
import { HTTP_STATUS } from '../config/http';
import { LOGIN_DELAY_MS } from '../config/limits';
import type { TAppEnv } from '../env';
import { normalizeSettings } from '../domain/userSettings';
import { HttpError } from '../lib/http';
import {
  changePasswordSchema,
  loginSchema,
  noticeMarkSchema,
  settingsPatchSchema,
} from '../validation/auth';
import { parseBody } from '../validation/common';

const publicUser = (u: { login: string; mustChange: boolean }) => ({
  login: u.login,
  mustChange: u.mustChange,
});

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Вход и выход: доступны без сессии. */
export const publicAuth = new Hono<TAppEnv>()
  .post('/login', async (c) => {
    const body = await parseBody(c, loginSchema);
    const db = c.env.DB;
    const login = body.login.toLowerCase();
    const ip = c.req.header('CF-Connecting-IP') ?? 'local';
    const keys = [`u:${login}`, `ip:${ip}`];
    const now = Date.now();

    const wait = await lockedFor(db, keys, now);
    if (wait > 0)
      return c.json(
        { error: 'too_many_attempts', retryAfter: wait },
        HTTP_STATUS.TOO_MANY_REQUESTS,
      );

    const loginOk = LOGIN_PATTERN.test(login) && login.length >= AUTH.LOGIN_MIN;
    let user = loginOk ? await findUserByLogin(db, login) : null;
    let ok = false;
    if (user && !user.disabled) {
      ok = await verifyPassword(body.password, user.passwordHash);
    } else if (
      !user &&
      loginOk &&
      (await countUsers(db)) === 0 &&
      c.env.CRM_PASSWORD &&
      sameString(body.password, c.env.CRM_PASSWORD)
    ) {
      // Первый вход после перехода на логины: этот человек становится первым пользователем
      // и получает всех уже существующих лидов. Пароль придётся сразу сменить.
      user = await createUser(
        db,
        { login, passwordHash: await hashPassword(body.password), mustChange: true },
        now,
      ).then((u) => (u ? { ...u, passwordHash: '' } : null));
      ok = user !== null;
    } else {
      await verifyPassword(body.password, DUMMY_HASH); // время ответа не выдаёт, есть ли логин
    }

    if (!ok || !user) {
      await recordFailure(db, keys, now);
      await pause(LOGIN_DELAY_MS); // притормаживаем подбор
      return c.json({ error: 'wrong_credentials' }, HTTP_STATUS.UNAUTHORIZED);
    }

    await clearFailures(db, keys);
    await purgeDeadSessions(db, now);
    const token = await createSession(db, user.id, c.req.header('User-Agent') ?? '', now);
    c.header('Set-Cookie', sessionCookie(token));
    return c.json({ ok: true, user: publicUser(user) });
  })

  .all('/logout', async (c) => {
    const session = await findSession(
      c.env.DB,
      readCookie(c.req.header('Cookie'), AUTH.COOKIE),
      Date.now(),
    );
    if (session) await deleteSession(c.env.DB, session.id);
    c.header('Set-Cookie', clearSessionCookie);
    return c.json({ ok: true });
  });

/** Данные о себе и смена пароля: только после входа. Разрешены и до смены временного пароля. */
export const meApi = new Hono<TAppEnv>()
  .get('/me', (c) => c.json({ user: publicUser(c.var.user) }))

  .post('/me/password', async (c) => {
    const body = await parseBody(c, changePasswordSchema);
    const db = c.env.DB;
    const { user, sessionId } = c.var;
    const keys = [`pw:${user.id}`];
    const now = Date.now();
    const wait = await lockedFor(db, keys, now);
    if (wait > 0)
      return c.json(
        { error: 'too_many_attempts', retryAfter: wait },
        HTTP_STATUS.TOO_MANY_REQUESTS,
      );

    const full = await findUserById(db, user.id);
    if (!full || !(await verifyPassword(body.current, full.passwordHash))) {
      await recordFailure(db, keys, now);
      await pause(LOGIN_DELAY_MS);
      throw new HttpError(HTTP_STATUS.FORBIDDEN, 'wrong_current_password');
    }
    const problem = passwordProblem(body.next, user.login);
    if (problem) throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'weak_password', problem);
    if (body.next === body.current)
      throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'weak_password', 'same_as_old');

    await setPassword(db, user.id, await hashPassword(body.next), false, now);
    await clearFailures(db, keys);
    await deleteUserSessions(db, user.id, sessionId); // другие устройства войдут заново
    return c.json({ ok: true, user: publicUser({ login: user.login, mustChange: false }) });
  })

  .get('/me/settings', async (c) =>
    c.json({ settings: await getUserSettings(c.env.DB, c.var.user.id) }),
  )

  .patch('/me/settings', async (c) => {
    const patch = await parseBody(c, settingsPatchSchema);
    const current = await getUserSettings(c.env.DB, c.var.user.id);
    const next = normalizeSettings({
      ...current,
      ...patch,
      profile: { ...current.profile, ...patch.profile },
    });
    await saveUserSettings(c.env.DB, c.var.user.id, next);
    return c.json({ settings: next });
  })

  .get('/me/notices', async (c) =>
    c.json({ items: await listNoticeState(c.env.DB, c.var.user.id) }),
  )

  .post('/me/notices', async (c) => {
    const { ids, read, popped } = await parseBody(c, noticeMarkSchema);
    await markNotices(c.env.DB, c.var.user.id, ids, { read, popped }, Date.now());
    return c.json({ ok: true });
  })

  .post('/me/logout-all', async (c) => {
    await deleteUserSessions(c.env.DB, c.var.user.id);
    c.header('Set-Cookie', clearSessionCookie);
    return c.json({ ok: true });
  });
