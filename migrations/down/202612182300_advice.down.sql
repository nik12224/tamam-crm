-- Откат 202612182300_advice.sql: кнопка «Совет» и помощники пропадут, данные лидов не трогаются.
DROP TRIGGER IF EXISTS trg_advice_ver_ins;
DROP TRIGGER IF EXISTS trg_advice_ver_upd;
DROP INDEX IF EXISTS idx_advice_owner_lead;
DROP INDEX IF EXISTS idx_advice_owner_status;
DROP TABLE IF EXISTS advice_requests;
DROP INDEX IF EXISTS idx_advice_helpers_owner;
DROP TABLE IF EXISTS advice_helpers;
