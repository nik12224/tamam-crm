-- Откат 202612162100_demo_links.sql: короткие ссылки перестанут работать, история открытий пропадёт.
DROP INDEX IF EXISTS idx_demo_opens_site_at;
DROP INDEX IF EXISTS idx_demo_opens_owner_at;
DROP TABLE IF EXISTS demo_opens;
DROP INDEX IF EXISTS idx_demo_links_owner;
DROP TABLE IF EXISTS demo_links;
