// Tamam CRM на Cloudflare: статика (public/) + API к базе D1 + вход по паролю.
// Пароль хранится только в секрете CRM_PASSWORD (Cloudflare → Worker → Settings → Variables and Secrets).

const COLS = new Set(['leads', 'sites']);
const PUBLIC = new Set(['/login.html', '/logo.png', '/splash.gif', '/favicon.ico', '/favicon.svg', '/favicon-32.png', '/apple-touch-icon.png', '/icon-512.png']);
const COOKIE = 'tamam_crm';
const STAGES = ['new','wrote','replied','sms4','warm','razbor','diag','offer','paid','pause','lost'];
const KINDS = ['mine','client','demo','razbor'];
let ready = false;

// Та же схема, что в migrations/0001_init.sql
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', niche TEXT NOT NULL DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'new' CHECK (stage IN ('new','wrote','replied','sms4','warm','razbor','diag','offer','paid','pause','lost')),
    approach TEXT NOT NULL DEFAULT '', tone TEXT NOT NULL DEFAULT '', text_only INTEGER NOT NULL DEFAULT 0 CHECK (text_only IN (0,1)),
    last_msg TEXT NOT NULL DEFAULT '', decided TEXT NOT NULL DEFAULT '', waits TEXT NOT NULL DEFAULT '', next_step TEXT NOT NULL DEFAULT '',
    next_date TEXT NOT NULL DEFAULT '', next_time TEXT NOT NULL DEFAULT '', waiting_since INTEGER, pains TEXT NOT NULL DEFAULT '', offer TEXT NOT NULL DEFAULT '',
    amount TEXT NOT NULL DEFAULT '', links TEXT NOT NULL DEFAULT '', extra TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage)`,
  `CREATE INDEX IF NOT EXISTS idx_leads_next ON leads(next_date, next_time)`,
  `CREATE INDEX IF NOT EXISTS idx_leads_niche ON leads(niche)`,
  `CREATE TABLE IF NOT EXISTS lead_history (id INTEGER PRIMARY KEY AUTOINCREMENT, lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE, pos INTEGER NOT NULL, at TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS idx_hist_lead ON lead_history(lead_id, pos)`,
  `CREATE TABLE IF NOT EXISTS sites (id TEXT PRIMARY KEY, lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL, title TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'demo' CHECK (kind IN ('mine','client','demo','razbor')), url TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '',
    niche TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sites_lead ON sites(lead_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sites_kind ON sites(kind)`
];
async function ensureSchema(db) {
  if (ready) return;
  await db.batch(SCHEMA.map(q => db.prepare(q)));
  ready = true;
}

// Карточка лида в интерфейсе (camelCase) ↔ колонки таблицы
const LEAD_MAP = { name:'name', phone:'phone', city:'city', niche:'niche', approach:'approach', tone:'tone', last:'last_msg', decided:'decided', waits:'waits',
  next:'next_step', nextDate:'next_date', nextTime:'next_time', pains:'pains', offer:'offer', amount:'amount', links:'links' };
const LEAD_KNOWN = new Set([...Object.keys(LEAD_MAP), 'stage', 'textOnly', 'waitingSince', 'history', 'updated', 'created', 'id']);
const str = v => (v == null ? '' : String(v)).slice(0, 20000);

function leadRow(id, d) {
  const now = Date.now();
  const extra = {};
  for (const k of Object.keys(d)) if (!LEAD_KNOWN.has(k)) extra[k] = d[k];
  const ws = Number(d.waitingSince);
  const row = { id, stage: STAGES.includes(d.stage) ? d.stage : 'new', text_only: d.textOnly ? 1 : 0,
    waiting_since: d.waitingSince && Number.isFinite(ws) && ws > 0 ? Math.round(ws) : null,
    extra: JSON.stringify(extra), created: Number(d.created) || Number(d.updated) || now, updated: Number(d.updated) || now };
  for (const [k, c] of Object.entries(LEAD_MAP)) row[c] = str(d[k]);
  const hist = Array.isArray(d.history) ? d.history.filter(h => h && typeof h === 'object').map(h => ({ at: str(h.d).slice(0, 40), text: str(h.t) })) : [];
  return { row, hist };
}
function leadDoc(r, hist) {
  const d = { stage: r.stage, textOnly: !!r.text_only, waitingSince: r.waiting_since ? String(r.waiting_since) : '', history: hist, updated: r.updated, created: r.created };
  for (const [k, c] of Object.entries(LEAD_MAP)) d[k] = r[c];
  try { Object.assign(d, JSON.parse(r.extra || '{}')); } catch (e) {}
  return d;
}
const SITE_MAP = { t:'title', k:'kind', url:'url', city:'city', niche:'niche', note:'note' };
function siteDoc(r) { return { t: r.title, k: r.kind, url: r.url, city: r.city, niche: r.niche, note: r.note, leadId: r.lead_id || '', created: r.created, updated: r.updated }; }

async function listCol(db, col) {
  if (col === 'leads') {
    const [{ results: leads }, { results: hist }] = await db.batch([
      db.prepare('SELECT * FROM leads'),
      db.prepare('SELECT lead_id, at, text FROM lead_history ORDER BY lead_id, pos')
    ]);
    const byLead = {};
    for (const h of hist) (byLead[h.lead_id] ||= []).push({ d: h.at, t: h.text });
    return leads.map(r => ({ id: r.id, data: leadDoc(r, byLead[r.id] || []) }));
  }
  const { results } = await db.prepare('SELECT * FROM sites').all();
  return results.map(r => ({ id: r.id, data: siteDoc(r) }));
}

async function putDoc(db, col, id, d) {
  if (col === 'leads') {
    const { row, hist } = leadRow(id, d);
    const cols = Object.keys(row);
    const stmts = [
      db.prepare(`INSERT INTO leads (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})
        ON CONFLICT(id) DO UPDATE SET ${cols.filter(c => c !== 'id' && c !== 'created').map(c => `${c}=excluded.${c}`).join(',')}`).bind(...cols.map(c => row[c])),
      db.prepare('DELETE FROM lead_history WHERE lead_id = ?').bind(id),
      ...hist.map((h, i) => db.prepare('INSERT INTO lead_history (lead_id, pos, at, text) VALUES (?, ?, ?, ?)').bind(id, i, h.at, h.text))
    ];
    await db.batch(stmts);
    return;
  }
  const now = Date.now();
  let leadId = d.leadId ? String(d.leadId) : null;
  if (leadId) { const ok = await db.prepare('SELECT 1 FROM leads WHERE id = ?').bind(leadId).first(); if (!ok) leadId = null; }
  const row = { id, lead_id: leadId, kind: KINDS.includes(d.k) ? d.k : 'demo', created: Number(d.created) || now, updated: Number(d.updated) || now };
  for (const [k, c] of Object.entries(SITE_MAP)) if (c !== 'kind') row[c] = str(d[k]).slice(0, 2000);
  const cols = Object.keys(row);
  await db.prepare(`INSERT INTO sites (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})
    ON CONFLICT(id) DO UPDATE SET ${cols.filter(c => c !== 'id' && c !== 'created').map(c => `${c}=excluded.${c}`).join(',')}`).bind(...cols.map(c => row[c])).run();
}

async function delDoc(db, col, id) {
  if (col === 'leads') await db.batch([db.prepare('DELETE FROM lead_history WHERE lead_id = ?').bind(id), db.prepare('UPDATE sites SET lead_id = NULL WHERE lead_id = ?').bind(id), db.prepare('DELETE FROM leads WHERE id = ?').bind(id)]);
  else await db.prepare('DELETE FROM sites WHERE id = ?').bind(id).run();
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
      try {
      await ensureSchema(env.DB);

      if (req.method === 'GET' && !id) return json(await listCol(env.DB, col));
      if (!id || id.length > 120) return json({ error: 'bad_id' }, 400);
      if (req.method === 'PUT') {
        let data;
        try { data = await req.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
        if (!data || typeof data !== 'object' || Array.isArray(data)) return json({ error: 'bad_json' }, 400);
        if (JSON.stringify(data).length > 300000) return json({ error: 'too_large' }, 413);
        await putDoc(env.DB, col, id, data);
        return json({ ok: true });
      }
      if (req.method === 'DELETE') { await delDoc(env.DB, col, id); return json({ ok: true }); }
      return json({ error: 'method' }, 405);
      } catch (e) { console.error(e); return json({ error: 'db_error', detail: String(e && e.message || e).slice(0, 300) }, 500); }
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
