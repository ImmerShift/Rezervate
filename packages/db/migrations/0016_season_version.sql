-- A second save of a season that a different person changed is refused (6.1.3).
ALTER TABLE seasons ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
