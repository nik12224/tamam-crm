// Tamam CRM на Cloudflare: статика (public/) + API к базе D1 + вход по паролю.
// Пароль хранится только в секрете CRM_PASSWORD (Cloudflare → Worker → Settings → Variables and Secrets).

const COLS = new Set(['leads', 'sites']);
const PUBLIC = new Set(['/login.html', '/logo.png', '/splash.gif', '/favicon.ico']);
const COOKIE = 'tamam_crm';
let ready = false;

async function ensureSchema(db) {
  if (ready) return;
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (col, id))'
  ).run();
  ready = true;
}

async function sessionToken(password) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('tamam-crm-session-v1'));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function sameString(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function getCookie(req, name) {
  const c = req.headers.get('Cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : '';
}

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (!env.CRM_PASSWORD) {
      return new Response('CRM не настроена: добавьте секрет CRM_PASSWORD в Cloudflare (Worker → Settings → Variables and Secrets).', { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    const token = await sessionToken(env.CRM_PASSWORD);
    const authed = sameString(getCookie(req, COOKIE), token);

    // Вход
    if (path === '/api/login' && req.method === 'POST') {
      let body = {};
      try { body = await req.json(); } catch (e) {}
      const ok = typeof body.password === 'string' && sameString(body.password, env.CRM_PASSWORD);
      if (!ok) {
        await new Promise(r => setTimeout(r, 1200)); // притормаживаем подбор пароля
        return json({ ok: false, error: 'wrong_password' }, 401);
      }
      return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000` });
    }
    if (path === '/api/logout') {
      return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
    }

    // Данные
    if (path.startsWith('/api/')) {
      if (!authed) return json({ error: 'unauthorized' }, 401);
      const [, , col, id] = path.split('/');
      if (!COLS.has(col)) return json({ error: 'not_found' }, 404);
      await ensureSchema(env.DB);

      if (req.method === 'GET' && !id) {
        const { results } = await env.DB.prepare('SELECT id, data FROM docs WHERE col = ?').bind(col).all();
        return json(results.map(r => ({ id: r.id, data: JSON.parse(r.data) })));
      }
      if (!id || id.length > 120) return json({ error: 'bad_id' }, 400);
      if (req.method === 'PUT') {
        let data;
        try { data = await req.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
        if (!data || typeof data !== 'object' || Array.isArray(data)) return json({ error: 'bad_json' }, 400);
        const s = JSON.stringify(data);
        if (s.length > 200000) return json({ error: 'too_large' }, 413);
        await env.DB.prepare('INSERT INTO docs (col, id, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT(col, id) DO UPDATE SET data = excluded.data, updated = excluded.updated')
          .bind(col, id, s, Date.now()).run();
        return json({ ok: true });
      }
      if (req.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM docs WHERE col = ? AND id = ?').bind(col, id).run();
        return json({ ok: true });
      }
      return json({ error: 'method' }, 405);
    }

    // Страницы
    if (!authed && !PUBLIC.has(path)) {
      return Response.redirect(new URL('/login.html', url).toString(), 302);
    }
    if (authed && path === '/login.html') {
      return Response.redirect(new URL('/', url).toString(), 302);
    }
    const assetUrl = new URL(url);
    if (assetUrl.pathname === '/') assetUrl.pathname = '/index.html';
    const res = await env.ASSETS.fetch(new Request(assetUrl.toString(), req));
    const h = new Headers(res.headers);
    h.set('X-Robots-Tag', 'noindex, nofollow');
    h.set('X-Frame-Options', 'DENY');
    if (path === '/' || path.endsWith('.html')) h.set('Cache-Control', 'no-store');
    return new Response(res.body, { status: res.status, headers: h });
  }
};
