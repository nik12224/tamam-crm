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
import { claimInvite, emailTaken, isInviteOpen, isOwner, releaseInvite } from '../auth/inviteStore';
import { listNoticeState, markNotices } from '../auth/noticeState';
import {
  checkRecoveryCode,
  consumeReset,
  findReset,
  recoveryCreated,
  setRecoveryCode,
} from '../auth/recoveryStore';
import { unlinkTelegram } from '../auth/telegramStore';
import { clearSessionCookie, readCookie, sameString, sessionCookie } from '../auth/session';
import { AUTH, LOGIN_PATTERN } from '../config/auth';
import { HTTP_STATUS } from '../config/http';
import { INVITE } from '../config/invite';
import { LOGIN_DELAY_MS } from '../config/limits';
import { RECOVERY } from '../config/recovery';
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
import { registerSchema } from '../validation/invite';
import { recoverSchema, recoveryCreateSchema, resetSchema } from '../validation/recovery';

const publicUser = (u: { login: string; mustChange: boolean }) => ({
  login: u.login,
  mustChange: u.mustChange,
});

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const tooMany = (wait: number) =>
  Response.json(
    { error: 'too_many_attempts', retryAfter: wait },
    { status: HTTP_STATUS.TOO_MANY_REQUESTS },
  );

/**
 * Пароль восстановлен (по коду или по ссылке): новый пароль, новый код восстановления взамен старого,
 * все устройства выходят, человек сразу входит здесь. Новый код отдаётся один раз.
 */
async function finishRecovery(
  db: D1Database,
  user: { id: string; login: string },
  password: string,
  device: string,
  now: number,
): Promise<{ cookie: string; recoveryCode: string }> {
  await setPassword(db, user.id, await hashPassword(password), false, now);
  const recoveryCode = await setRecoveryCode(db, user.id, now);
  await deleteUserSessions(db, user.id);
  // Telegram открывает CRM без пароля: чужая привязка не должна пережить восстановление
  await unlinkTelegram(db, user.id);
  await clearFailures(db, [`u:${user.login}`, `pw:${user.id}`]);
  const token = await createSession(db, user.id, device, now);
  return { cookie: sessionCookie(token), recoveryCode };
}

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

  // Работает ли ссылка-приглашение: страница регистрации спрашивает до показа формы.
  .get('/invite/:code', async (c) => {
    const code = c.req.param('code');
    const open = code.length <= INVITE.CODE_MAX && (await isInviteOpen(c.env.DB, code, Date.now()));
    if (!open) throw new HttpError(HTTP_STATUS.NOT_FOUND, 'invite_invalid');
    return c.json({ ok: true });
  })

  // Регистрация по ссылке-приглашению: человек сам задаёт логин и пароль и сразу входит.
  // Без работающей ссылки зарегистрироваться нельзя. Почта пока не проверяется письмом.
  .post('/register', async (c) => {
    const body = await parseBody(c, registerSchema);
    const db = c.env.DB;
    const ip = c.req.header('CF-Connecting-IP') ?? 'local';
    const keys = [`reg:${ip}`];
    const now = Date.now();

    const wait = await lockedFor(db, keys, now);
    if (wait > 0)
      return c.json(
        { error: 'too_many_attempts', retryAfter: wait },
        HTTP_STATUS.TOO_MANY_REQUESTS,
      );
    // Считаем только попытки с неработающей ссылкой: целый класс с одного Wi-Fi не должен упереться в лимит.
    if (!(await isInviteOpen(db, body.code, now))) {
      await recordFailure(db, keys, now);
      await pause(LOGIN_DELAY_MS);
      throw new HttpError(HTTP_STATUS.NOT_FOUND, 'invite_invalid');
    }

    const problem = passwordProblem(body.password, body.login);
    if (problem) throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'weak_password', problem);
    if (await findUserByLogin(db, body.login))
      throw new HttpError(HTTP_STATUS.CONFLICT, 'login_taken');
    if (await emailTaken(db, body.email)) throw new HttpError(HTTP_STATUS.CONFLICT, 'email_taken');

    const inviteId = await claimInvite(db, body.code, now);
    if (!inviteId) throw new HttpError(HTTP_STATUS.NOT_FOUND, 'invite_invalid');
    const user = await createUser(
      db,
      {
        login: body.login,
        passwordHash: await hashPassword(body.password),
        mustChange: false,
        name: body.name,
        email: body.email,
        contacts: {
          telegram: body.telegram,
          instagram: body.instagram,
          whatsapp: body.whatsapp,
        },
        inviteId,
      },
      now,
    );
    if (!user) {
      // Логин или почту заняли в ту же секунду: место по ссылке возвращаем.
      await releaseInvite(db, inviteId);
      throw new HttpError(
        HTTP_STATUS.CONFLICT,
        (await findUserByLogin(db, body.login)) ? 'login_taken' : 'email_taken',
      );
    }

    // Код восстановления пароля: страница покажет его один раз и попросит сохранить.
    const recoveryCode = await setRecoveryCode(db, user.id, now);
    const token = await createSession(db, user.id, c.req.header('User-Agent') ?? '', now);
    c.header('Set-Cookie', sessionCookie(token));
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, user: publicUser(user), recoveryCode }, HTTP_STATUS.CREATED);
  })

  // «Забыли пароль»: логин, код восстановления и новый пароль. Почта не нужна.
  // Ответ на неверный логин и на неверный код один и тот же: по нему не узнать, есть ли такой человек.
  .post('/recover', async (c) => {
    const body = await parseBody(c, recoverSchema);
    const db = c.env.DB;
    const ip = c.req.header('CF-Connecting-IP') ?? 'local';
    const keys = [`rec:u:${body.login}`, `rec:ip:${ip}`];
    const now = Date.now();

    const wait = await lockedFor(db, keys, now);
    if (wait > 0) return tooMany(wait);
    // Слабый пароль отклоняем до проверки кода: попытка при этом не тратится.
    const problem = passwordProblem(body.password, body.login);
    if (problem) throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'weak_password', problem);

    const user = LOGIN_PATTERN.test(body.login) ? await findUserByLogin(db, body.login) : null;
    const ok = user && !user.disabled ? await checkRecoveryCode(db, user.id, body.code) : false;
    if (!ok || !user) {
      await recordFailure(db, keys, now);
      await pause(LOGIN_DELAY_MS);
      return c.json({ error: 'wrong_recovery' }, HTTP_STATUS.UNAUTHORIZED);
    }

    const done = await finishRecovery(
      db,
      user,
      body.password,
      c.req.header('User-Agent') ?? '',
      now,
    );
    await clearFailures(db, keys);
    c.header('Set-Cookie', done.cookie);
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      user: publicUser({ login: user.login, mustChange: false }),
      recoveryCode: done.recoveryCode,
    });
  })

  // Работает ли ссылка сброса от владельца и для какого она логина: страница спрашивает до показа формы.
  .get('/reset/:token', async (c) => {
    const token = c.req.param('token');
    const found =
      token.length <= RECOVERY.RESET_TOKEN_MAX
        ? await findReset(c.env.DB, token, Date.now())
        : null;
    if (!found) throw new HttpError(HTTP_STATUS.NOT_FOUND, 'reset_invalid');
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, login: found.login });
  })

  // Новый пароль по одноразовой ссылке от владельца CRM.
  .post('/reset', async (c) => {
    const body = await parseBody(c, resetSchema);
    const db = c.env.DB;
    const ip = c.req.header('CF-Connecting-IP') ?? 'local';
    const keys = [`rst:${ip}`];
    const now = Date.now();

    const wait = await lockedFor(db, keys, now);
    if (wait > 0) return tooMany(wait);
    const found = await findReset(db, body.token, now);
    if (!found) {
      await recordFailure(db, keys, now);
      await pause(LOGIN_DELAY_MS);
      throw new HttpError(HTTP_STATUS.NOT_FOUND, 'reset_invalid');
    }
    const problem = passwordProblem(body.password, found.login);
    if (problem) throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'weak_password', problem);
    // Ссылка гасится одним запросом: вторая вкладка с той же ссылкой уже не пройдёт.
    if ((await consumeReset(db, body.token, now)) !== found.userId)
      throw new HttpError(HTTP_STATUS.NOT_FOUND, 'reset_invalid');

    const done = await finishRecovery(
      db,
      { id: found.userId, login: found.login },
      body.password,
      c.req.header('User-Agent') ?? '',
      now,
    );
    c.header('Set-Cookie', done.cookie);
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      user: publicUser({ login: found.login, mustChange: false }),
      recoveryCode: done.recoveryCode,
    });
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
  .get('/me', async (c) =>
    c.json({
      user: {
        ...publicUser(c.var.user),
        owner: await isOwner(c.env.DB, c.var.user.id),
        // когда создан код восстановления пароля; 0: кода нет
        recovery: await recoveryCreated(c.env.DB, c.var.user.id),
      },
    }),
  )

  // Новый код восстановления: только с текущим паролем. Старый код перестаёт работать.
  .post('/me/recovery', async (c) => {
    const body = await parseBody(c, recoveryCreateSchema);
    const db = c.env.DB;
    const { user } = c.var;
    const keys = [`pw:${user.id}`];
    const now = Date.now();
    const wait = await lockedFor(db, keys, now);
    if (wait > 0) return tooMany(wait);
    const full = await findUserById(db, user.id);
    if (!full || !(await verifyPassword(body.current, full.passwordHash))) {
      await recordFailure(db, keys, now);
      await pause(LOGIN_DELAY_MS);
      throw new HttpError(HTTP_STATUS.FORBIDDEN, 'wrong_current_password');
    }
    await clearFailures(db, keys);
    c.header('Cache-Control', 'no-store');
    return c.json({ code: await setRecoveryCode(db, user.id, now), created: now });
  })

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
    await unlinkTelegram(c.env.DB, c.var.user.id);
    c.header('Set-Cookie', clearSessionCookie);
    return c.json({ ok: true });
  });
