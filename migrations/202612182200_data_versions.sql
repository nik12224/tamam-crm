-- Живое обновление экрана: счётчик изменений данных человека. Страница раз в несколько секунд спрашивает только его
-- (одна строка) и перечитывает лидов и сайты, когда число выросло. Счётчик поднимают триггеры при любой записи
-- в leads, lead_history, sites, demo_opens и touches, поэтому новые пути записи не нужно помнить. Только добавление.
CREATE TABLE IF NOT EXISTS data_versions (
  owner_id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0
);

CREATE TRIGGER IF NOT EXISTS trg_leads_ver_ins AFTER INSERT ON leads WHEN NEW.owner_id IS NOT NULL
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_leads_ver_upd AFTER UPDATE ON leads WHEN NEW.owner_id IS NOT NULL
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_leads_ver_del AFTER DELETE ON leads WHEN OLD.owner_id IS NOT NULL
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_hist_ver_ins AFTER INSERT ON lead_history
BEGIN
  INSERT INTO data_versions (owner_id, version)
    SELECT owner_id, 1 FROM leads WHERE id = NEW.lead_id AND owner_id IS NOT NULL
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_hist_ver_del AFTER DELETE ON lead_history
BEGIN
  INSERT INTO data_versions (owner_id, version)
    SELECT owner_id, 1 FROM leads WHERE id = OLD.lead_id AND owner_id IS NOT NULL
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_sites_ver_ins AFTER INSERT ON sites WHEN NEW.owner_id IS NOT NULL
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_sites_ver_upd AFTER UPDATE ON sites WHEN NEW.owner_id IS NOT NULL
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_sites_ver_del AFTER DELETE ON sites WHEN OLD.owner_id IS NOT NULL
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_demo_opens_ver_ins AFTER INSERT ON demo_opens
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_touches_ver_ins AFTER INSERT ON touches
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;
