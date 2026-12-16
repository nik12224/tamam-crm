-- Откат 202612161500_user_settings.sql: настройки помощника и уведомлений теряются, остальное не трогается.
ALTER TABLE users DROP COLUMN settings;
