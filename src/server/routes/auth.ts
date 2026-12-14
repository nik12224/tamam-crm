import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { loginCookie, logoutCookie, sameString, sessionToken } from '../auth/session';

export const authApi = new Hono<AppEnv>()
  .post('/login', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      body = {};
    }
    const password = (body as { password?: unknown } | null)?.password;
    const ok = typeof password === 'string' && sameString(password, c.env.CRM_PASSWORD);
    if (!ok) {
      await new Promise((r) => setTimeout(r, 1200)); // притормаживаем подбор пароля
      return c.json({ ok: false, error: 'wrong_password' }, 401);
    }
    c.header('Set-Cookie', loginCookie(await sessionToken(c.env.CRM_PASSWORD)));
    return c.json({ ok: true });
  })
  .all('/logout', (c) => {
    c.header('Set-Cookie', logoutCookie);
    return c.json({ ok: true });
  });
