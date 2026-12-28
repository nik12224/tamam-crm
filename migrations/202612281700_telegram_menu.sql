-- CRM внутри Telegram: какой адрес уже стоит на кнопке «CRM» у человека, чтобы не ставить её каждый раз.
-- Ту же колонку добавляет ensureSchema (ADDED_COLUMNS).
ALTER TABLE tg_links ADD COLUMN menu_url TEXT NOT NULL DEFAULT '';
