-- Откат 202612190900_oauth.sql. Ключи нейросетей, выданные через «Разрешить», остаются в ai_tokens и работают дальше.
DROP INDEX IF EXISTS idx_oauth_refresh_owner;
DROP TABLE IF EXISTS oauth_refresh;
DROP INDEX IF EXISTS idx_oauth_codes_expires;
DROP TABLE IF EXISTS oauth_codes;
DROP TABLE IF EXISTS oauth_clients;
