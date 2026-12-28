-- Свои стадии воронки: у каждого человека одна строка со списком стадий (JSON).
-- Своя стадия лида лежит в own_stage, в stage при этом остаётся 'replied': CHECK старой колонки не меняется.
-- То же самое создаёт ensureSchema.
CREATE TABLE IF NOT EXISTS lead_funnels (
  owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  stages TEXT NOT NULL,
  updated INTEGER NOT NULL
);

ALTER TABLE leads ADD COLUMN own_stage TEXT;

CREATE TRIGGER IF NOT EXISTS trg_lead_funnels_ver_ins AFTER INSERT ON lead_funnels
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_lead_funnels_ver_upd AFTER UPDATE ON lead_funnels
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_lead_funnels_ver_del AFTER DELETE ON lead_funnels
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;
