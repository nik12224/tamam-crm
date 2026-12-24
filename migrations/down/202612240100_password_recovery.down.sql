-- Откат 202612240100_password_recovery.sql: коды восстановления и ссылки сброса перестают работать. Пароли и люди остаются.
DROP INDEX IF EXISTS idx_password_resets_user;
DROP TABLE IF EXISTS password_resets;
ALTER TABLE users DROP COLUMN recovery_created;
ALTER TABLE users DROP COLUMN recovery_hash;
