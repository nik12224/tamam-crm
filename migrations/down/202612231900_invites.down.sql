-- Откат 202612231900_invites.sql: ссылки-приглашения, имена, почта и контакты людей теряются. Сами люди и их лиды остаются.
DROP INDEX IF EXISTS idx_users_email;
ALTER TABLE users DROP COLUMN invite_id;
ALTER TABLE users DROP COLUMN contacts;
ALTER TABLE users DROP COLUMN email;
ALTER TABLE users DROP COLUMN name;
DROP TABLE IF EXISTS invites;
