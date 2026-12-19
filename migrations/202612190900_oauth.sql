-- Вход нейросети по кнопке «Разрешить» (OAuth 2.1 + PKCE для MCP-клиентов вроде Claude).
-- Программа регистрируется сама (oauth_clients), человек жмёт «Разрешить», получает одноразовый код (oauth_codes),
-- программа меняет его на обычный ключ нейросети в ai_tokens и ключ продления (oauth_refresh).
CREATE TABLE IF NOT EXISTS oauth_clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  redirect_uris TEXT NOT NULL DEFAULT '[]',
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL,
  challenge TEXT NOT NULL,
  level TEXT NOT NULL,
  expires INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0,1))
);
CREATE INDEX IF NOT EXISTS idx_oauth_codes_expires ON oauth_codes(expires);

CREATE TABLE IF NOT EXISTS oauth_refresh (
  token_hash TEXT PRIMARY KEY,
  ai_token_id TEXT NOT NULL UNIQUE REFERENCES ai_tokens(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_oauth_refresh_owner ON oauth_refresh(owner_id);
