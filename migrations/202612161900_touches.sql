-- Касания: когда человек написал, позвонил или дожал лида. Из них считается счётчик «12 из 20» на экране «Сегодня».
-- Одна строка на событие; день считает интерфейс по часовому поясу человека. Только добавление.
CREATE TABLE IF NOT EXISTS touches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_touches_owner_at ON touches(owner_id, at);
