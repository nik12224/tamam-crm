-- «Совет» в карточке лида. Задание кладёт CRM, выполняет помощник на компьютере человека (Mac, Windows, Linux)
-- через его Claude Code, ответ возвращается в CRM. Ключ помощника хранится только хешем. Только добавление.
CREATE TABLE IF NOT EXISTS advice_helpers (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created INTEGER NOT NULL,
  last_seen INTEGER,
  revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0,1))
);
CREATE INDEX IF NOT EXISTS idx_advice_helpers_owner ON advice_helpers(owner_id);

CREATE TABLE IF NOT EXISTS advice_requests (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','thinking','done','error')),
  prompt TEXT NOT NULL DEFAULT '',
  result TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  lead_updated INTEGER NOT NULL,
  created INTEGER NOT NULL,
  started INTEGER,
  done INTEGER
);
CREATE INDEX IF NOT EXISTS idx_advice_owner_status ON advice_requests(owner_id, status, created);
CREATE INDEX IF NOT EXISTS idx_advice_owner_lead ON advice_requests(owner_id, lead_id, created);

-- Готовый совет приходит в открытую карточку через живое обновление (data_versions).
CREATE TRIGGER IF NOT EXISTS trg_advice_ver_ins AFTER INSERT ON advice_requests
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_advice_ver_upd AFTER UPDATE ON advice_requests
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;
