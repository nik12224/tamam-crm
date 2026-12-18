-- Откат 202612182200_data_versions.sql: страница перестанет узнавать об изменениях сама (данные лидов не трогаются).
DROP TRIGGER IF EXISTS trg_leads_ver_ins;
DROP TRIGGER IF EXISTS trg_leads_ver_upd;
DROP TRIGGER IF EXISTS trg_leads_ver_del;
DROP TRIGGER IF EXISTS trg_hist_ver_ins;
DROP TRIGGER IF EXISTS trg_hist_ver_del;
DROP TRIGGER IF EXISTS trg_sites_ver_ins;
DROP TRIGGER IF EXISTS trg_sites_ver_upd;
DROP TRIGGER IF EXISTS trg_sites_ver_del;
DROP TRIGGER IF EXISTS trg_demo_opens_ver_ins;
DROP TRIGGER IF EXISTS trg_touches_ver_ins;
DROP TABLE IF EXISTS data_versions;
