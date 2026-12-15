-- Откат 202612160900_users_sessions_owner.sql. Перед откатом сделайте дамп в dumps/.
-- Лиды и сайты остаются, но без владельца: разделение между людьми пропадает, входы и сессии удаляются.
-- Сервер (ensureSchema) при первом запросе заново создаст пустые таблицы и колонки.
DROP INDEX IF EXISTS idx_sites_owner;
DROP INDEX IF EXISTS idx_leads_owner;
ALTER TABLE sites DROP COLUMN owner_id;
ALTER TABLE leads DROP COLUMN owner_id;
DROP TABLE IF EXISTS login_attempts;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS users;
