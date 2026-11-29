-- "Try it now" runs for visitors without an account. Kept for 24 hours, then deleted.
CREATE TABLE try_runs (
  id TEXT PRIMARY KEY,          -- hash of the token in the visitor's link
  sentence TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  details TEXT,                 -- JSON from the writer, checked in code
  draft TEXT,                   -- JSON
  reply TEXT,
  explanation TEXT,             -- JSON
  working TEXT,
  error TEXT,
  created_at TEXT NOT NULL
);
