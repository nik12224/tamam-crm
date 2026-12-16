-- Какие уведомления помощника человек уже прочитал и какие уже всплывали. Общее для всех его устройств.
-- Старше двух недель строки чистятся при записи. Только добавление.
CREATE TABLE IF NOT EXISTS notice_state (
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notice_id TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0,1)),
  popped INTEGER NOT NULL DEFAULT 0 CHECK (popped IN (0,1)),
  at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, notice_id)
);
