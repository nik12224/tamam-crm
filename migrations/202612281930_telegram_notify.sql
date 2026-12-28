-- Уведомления бота при закрытой CRM: что уже отправлено и кто остановил бота в Telegram.
-- То же самое делает ensureSchema (TELEGRAM_TABLES и ADDED_COLUMNS).
ALTER TABLE tg_links ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS tg_sent (
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notice_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 1,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  PRIMARY KEY (owner_id, notice_id)
);
