-- One row per tree. `data` is JSON: { people, links }. Edit codes are only stored hashed.
CREATE TABLE trees (
  id TEXT PRIMARY KEY,
  edit_code_hash TEXT NOT NULL UNIQUE,
  view_token TEXT UNIQUE, -- null while sharing is off
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
