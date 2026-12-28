-- Откат 202612281930_telegram_notify.sql: привязки Telegram и лиды не меняются.
DROP TABLE IF EXISTS tg_sent;
ALTER TABLE tg_links DROP COLUMN blocked;
