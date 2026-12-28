-- Вкладки проекта: доступы (пароль зашифрован ключом VAULT_KEY), продления, файлы.
-- Файл лежит частями в base64: строка D1 не больше 2 МБ. Те же таблицы создаёт ensureSchema.
CREATE TABLE IF NOT EXISTS project_accesses (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  login TEXT NOT NULL DEFAULT '',
  secret TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS project_renewals (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  due TEXT NOT NULL,
  amount INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payer TEXT NOT NULL DEFAULT 'client' CHECK (payer IN ('me','client')),
  period TEXT NOT NULL DEFAULT 'year' CHECK (period IN ('month','year')),
  remind_days INTEGER NOT NULL DEFAULT 7,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS project_files (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  ready INTEGER NOT NULL DEFAULT 0 CHECK (ready IN (0,1)),
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS project_file_parts (
  file_id TEXT NOT NULL REFERENCES project_files(id) ON DELETE CASCADE,
  pos INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (file_id, pos)
);

CREATE INDEX IF NOT EXISTS idx_project_accesses_owner ON project_accesses(owner_id, project_id);

CREATE INDEX IF NOT EXISTS idx_project_renewals_owner ON project_renewals(owner_id, due);

CREATE INDEX IF NOT EXISTS idx_project_files_owner ON project_files(owner_id, project_id);

CREATE TRIGGER IF NOT EXISTS trg_project_accesses_ver_ins AFTER INSERT ON project_accesses
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_accesses_ver_upd AFTER UPDATE ON project_accesses
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_accesses_ver_del AFTER DELETE ON project_accesses
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_renewals_ver_ins AFTER INSERT ON project_renewals
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_renewals_ver_upd AFTER UPDATE ON project_renewals
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_renewals_ver_del AFTER DELETE ON project_renewals
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_files_ver_ins AFTER INSERT ON project_files
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_files_ver_upd AFTER UPDATE ON project_files
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_files_ver_del AFTER DELETE ON project_files
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;
