-- Бот Telegram: чей Telegram подключён, одноразовые коды привязки, черновики и номера обработанных сообщений.
-- Те же таблицы создаёт ensureSchema.
CREATE TABLE IF NOT EXISTS tg_links (
  owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tg_user_id INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  waiting TEXT NOT NULL DEFAULT '',
  waiting_at INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tg_codes (
  code_hash TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tg_drafts (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('lead','list','step')),
  data TEXT NOT NULL,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tg_updates (
  update_id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tg_codes_owner ON tg_codes(owner_id);

CREATE INDEX IF NOT EXISTS idx_tg_drafts_owner ON tg_drafts(owner_id);
