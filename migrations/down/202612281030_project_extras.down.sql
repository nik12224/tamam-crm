-- Откат 202612281030_project_extras.sql: доступы, продления и файлы пропадут, проекты не трогаются.
DROP TRIGGER IF EXISTS trg_project_accesses_ver_ins;
DROP TRIGGER IF EXISTS trg_project_accesses_ver_upd;
DROP TRIGGER IF EXISTS trg_project_accesses_ver_del;
DROP TRIGGER IF EXISTS trg_project_renewals_ver_ins;
DROP TRIGGER IF EXISTS trg_project_renewals_ver_upd;
DROP TRIGGER IF EXISTS trg_project_renewals_ver_del;
DROP TRIGGER IF EXISTS trg_project_files_ver_ins;
DROP TRIGGER IF EXISTS trg_project_files_ver_upd;
DROP TRIGGER IF EXISTS trg_project_files_ver_del;
DROP INDEX IF EXISTS idx_project_accesses_owner;
DROP INDEX IF EXISTS idx_project_renewals_owner;
DROP INDEX IF EXISTS idx_project_files_owner;
DROP TABLE IF EXISTS project_file_parts;
DROP TABLE IF EXISTS project_files;
DROP TABLE IF EXISTS project_renewals;
DROP TABLE IF EXISTS project_accesses;
