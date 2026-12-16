-- Ссылки на демо для лидов и открытия. Ссылка это короткое слово: /d/zerno ведёт на настоящее демо.
-- Сами демо не меняются: открытие считает CRM в момент переадресации. Только добавление.
CREATE TABLE IF NOT EXISTS demo_links (
  site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_demo_links_owner ON demo_links(owner_id);

-- Открытия: только факт и время, без адреса и данных посетителя.
CREATE TABLE IF NOT EXISTS demo_opens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_id TEXT NOT NULL,
  lead_id TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_demo_opens_owner_at ON demo_opens(owner_id, at);
CREATE INDEX IF NOT EXISTS idx_demo_opens_site_at ON demo_opens(site_id, at);
