-- Откат 202612281400_telegram.sql: Telegram у всех отключится, лиды не меняются.
DROP TABLE IF EXISTS tg_updates;
DROP TABLE IF EXISTS tg_drafts;
DROP TABLE IF EXISTS tg_codes;
DROP TABLE IF EXISTS tg_links;
