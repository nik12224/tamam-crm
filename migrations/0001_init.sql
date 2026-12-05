-- Tamam CRM: схема базы (Cloudflare D1 / SQLite).
-- Сервер (src/worker.js) создаёт эти таблицы сам при первом запросе, файл лежит для истории и для консоли D1.

CREATE TABLE IF NOT EXISTS leads (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL DEFAULT '',
  phone         TEXT NOT NULL DEFAULT '',
  city          TEXT NOT NULL DEFAULT '',
  niche         TEXT NOT NULL DEFAULT '',
  stage         TEXT NOT NULL DEFAULT 'new'
                CHECK (stage IN ('new','wrote','replied','sms4','warm','razbor','diag','offer','paid','pause','lost')),
  approach      TEXT NOT NULL DEFAULT '',
  tone          TEXT NOT NULL DEFAULT '',
  text_only     INTEGER NOT NULL DEFAULT 0 CHECK (text_only IN (0,1)),
  last_msg      TEXT NOT NULL DEFAULT '',
  decided       TEXT NOT NULL DEFAULT '',
  waits         TEXT NOT NULL DEFAULT '',
  next_step     TEXT NOT NULL DEFAULT '',
  next_date     TEXT NOT NULL DEFAULT '',   -- YYYY-MM-DD или пусто
  next_time     TEXT NOT NULL DEFAULT '',   -- HH:MM или пусто
  waiting_since INTEGER,                    -- мс, NULL = не ждём ответа
  pains         TEXT NOT NULL DEFAULT '',
  offer         TEXT NOT NULL DEFAULT '',
  amount        TEXT NOT NULL DEFAULT '',
  links         TEXT NOT NULL DEFAULT '',
  extra         TEXT NOT NULL DEFAULT '{}', -- поля, которых пока нет в схеме (JSON), чтобы ничего не терялось
  created       INTEGER NOT NULL,
  updated       INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_leads_next ON leads(next_date, next_time);
CREATE INDEX IF NOT EXISTS idx_leads_niche ON leads(niche);

CREATE TABLE IF NOT EXISTS lead_history (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  pos     INTEGER NOT NULL,                 -- порядок записей
  at      TEXT NOT NULL DEFAULT '',         -- как в карточке: «04.12 11:40»
  text    TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_hist_lead ON lead_history(lead_id, pos);

CREATE TABLE IF NOT EXISTS sites (
  id      TEXT PRIMARY KEY,
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  title   TEXT NOT NULL DEFAULT '',
  kind    TEXT NOT NULL DEFAULT 'demo' CHECK (kind IN ('mine','client','demo','razbor')),
  url     TEXT NOT NULL DEFAULT '',
  city    TEXT NOT NULL DEFAULT '',
  niche   TEXT NOT NULL DEFAULT '',
  note    TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sites_lead ON sites(lead_id);
CREATE INDEX IF NOT EXISTS idx_sites_kind ON sites(kind);
