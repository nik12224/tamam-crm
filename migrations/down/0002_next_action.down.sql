-- Откат 0002_next_action.sql: убирает колонки «Следующего шага». Данные в них будут потеряны.
-- Сервер (ensureSchema, ADDED_COLUMNS) при первом запросе снова добавит недостающие колонки.
ALTER TABLE leads DROP COLUMN next_action_type;
ALTER TABLE leads DROP COLUMN next_action_owner;
