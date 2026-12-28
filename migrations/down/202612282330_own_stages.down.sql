-- Откат 202612282330_own_stages.sql: стадии снова как были сначала, лиды со своих стадий окажутся в «В диалоге».
DROP TRIGGER IF EXISTS trg_lead_funnels_ver_ins;
DROP TRIGGER IF EXISTS trg_lead_funnels_ver_upd;
DROP TRIGGER IF EXISTS trg_lead_funnels_ver_del;
DROP TABLE IF EXISTS lead_funnels;
ALTER TABLE leads DROP COLUMN own_stage;
