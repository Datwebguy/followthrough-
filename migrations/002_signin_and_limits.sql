-- Sign-in codes sit beside the one-time link, both stored only as hashes.
ALTER TABLE sign_in_links ADD COLUMN code_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE sign_in_links ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sign_in_links ADD COLUMN created_at TEXT NOT NULL DEFAULT '';

-- Counts per time window, used for sign-in limits and the doorbells.
CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  window INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, window)
);

-- One row each time a doorbell or the 30 minute check runs its work.
CREATE TABLE job_runs (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  result TEXT
);
