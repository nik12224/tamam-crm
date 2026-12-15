-- Откат 0001_init.sql: удаляет все таблицы CRM вместе с данными. Перед запуском сделайте дамп в dumps/.
DROP TABLE IF EXISTS sites;
DROP TABLE IF EXISTS lead_history;
DROP TABLE IF EXISTS leads;
