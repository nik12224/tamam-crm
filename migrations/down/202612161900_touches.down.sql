-- Откат 202612161900_touches.sql: счётчик касаний начнётся с нуля.
DROP INDEX IF EXISTS idx_touches_owner_at;
DROP TABLE IF EXISTS touches;
