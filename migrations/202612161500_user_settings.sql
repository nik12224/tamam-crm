-- Настройки человека (имя помощника, утренняя сводка, напоминания) одним JSON. Только добавление.
ALTER TABLE users ADD COLUMN settings TEXT NOT NULL DEFAULT '{}';
