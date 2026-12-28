-- Откат 202612281700_telegram_menu.sql: привязки Telegram и лиды не меняются.
ALTER TABLE tg_links DROP COLUMN menu_url;
