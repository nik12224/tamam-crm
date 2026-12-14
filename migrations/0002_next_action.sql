-- Tamam CRM: структурированный «Следующий шаг» (DEVTAMAM-0029, Этап 1б).
-- Только добавление колонок, существующие данные не меняются.
-- Сервер (src/server/db/schema.ts) добавляет эти колонки сам при первом запросе, если их ещё нет.
-- Поэтому вручную этот файл к боевой базе применять не нужно: ALTER упадёт с «duplicate column name».

-- Чей ход: me = мой, client = ждём клиента (совпадает с меткой «жду ответа», waiting_since).
ALTER TABLE leads ADD COLUMN next_action_owner TEXT NOT NULL DEFAULT 'me'
  CHECK (next_action_owner IN ('me','client'));

-- Тип действия: Написать, Отправить демо, Созвон, Дожим, Встреча.
ALTER TABLE leads ADD COLUMN next_action_type TEXT NOT NULL DEFAULT 'message'
  CHECK (next_action_type IN ('message','demo','call','followup','meeting'));
