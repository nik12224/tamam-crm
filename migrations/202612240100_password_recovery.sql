-- Восстановление пароля без почты.
-- 1) Код восстановления: человек получает его при регистрации или создаёт в «Профиле». В базе только хеш SHA-256.
ALTER TABLE users ADD COLUMN recovery_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN recovery_created INTEGER NOT NULL DEFAULT 0;

-- 2) Одноразовая ссылка сброса: её создаёт владелец CRM для человека, который потерял и пароль, и код.
-- id это хеш SHA-256 от токена из ссылки; сама ссылка видна владельцу один раз, живёт сутки.
CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id);
