-- «Задачи и проекты»: проект с дорогой из этапов, задачи (в проекте и сами по себе), оплаты, история.
-- Только добавление, данные лидов не трогаются.
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  client TEXT NOT NULL DEFAULT '',
  what TEXT NOT NULL DEFAULT '',
  due TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS project_stages (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  pos INTEGER NOT NULL,
  title TEXT NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('prep','work','launch','support')),
  goal TEXT NOT NULL DEFAULT '',
  started_at INTEGER,
  done_at INTEGER
);

CREATE TABLE IF NOT EXISTS project_tasks (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  stage_id TEXT REFERENCES project_stages(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  who TEXT NOT NULL DEFAULT 'me' CHECK (who IN ('me','client')),
  due TEXT NOT NULL DEFAULT '',
  done_at INTEGER,
  pos INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS project_payments (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage_id TEXT REFERENCES project_stages(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  paid_at INTEGER,
  pos INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS project_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  text TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id, updated);
CREATE INDEX IF NOT EXISTS idx_project_stages_owner ON project_stages(owner_id, project_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_owner ON project_tasks(owner_id, project_id);
CREATE INDEX IF NOT EXISTS idx_project_payments_owner ON project_payments(owner_id, project_id);
CREATE INDEX IF NOT EXISTS idx_project_history_owner ON project_history(owner_id, project_id);

-- Правки проектов приходят на другие устройства через живое обновление (data_versions).
CREATE TRIGGER IF NOT EXISTS trg_projects_ver_ins AFTER INSERT ON projects
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_projects_ver_upd AFTER UPDATE ON projects
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_projects_ver_del AFTER DELETE ON projects
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_stages_ver_ins AFTER INSERT ON project_stages
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_stages_ver_upd AFTER UPDATE ON project_stages
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_stages_ver_del AFTER DELETE ON project_stages
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_tasks_ver_ins AFTER INSERT ON project_tasks
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_tasks_ver_upd AFTER UPDATE ON project_tasks
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_tasks_ver_del AFTER DELETE ON project_tasks
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_payments_ver_ins AFTER INSERT ON project_payments
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_payments_ver_upd AFTER UPDATE ON project_payments
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (NEW.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_payments_ver_del AFTER DELETE ON project_payments
BEGIN
  INSERT INTO data_versions (owner_id, version) VALUES (OLD.owner_id, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;
END;
