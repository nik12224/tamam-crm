-- Регистрация по ссылке-приглашению: владелец CRM создаёт ссылку, люди сами заводят себе вход.
-- Код ссылки хранится открыто (не хеш): владельцу нужно видеть и копировать ссылку повторно,
-- а сама ссылка ограничена числом людей и сроком и отключается одной кнопкой.
CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  max_uses INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  expires INTEGER NOT NULL,
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0,1)),
  created INTEGER NOT NULL
);

-- Кто зарегистрировался: имя, почта (пока без проверки письмом) и контакты для связи.
ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN contacts TEXT NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN invite_id TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email <> '';
