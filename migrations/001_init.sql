CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  notify_slack INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,               -- hash of the session token
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE sign_in_links (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE cases (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  other_party TEXT NOT NULL DEFAULT '',
  other_party_email TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'correspondence',
  what_is_owed TEXT NOT NULL DEFAULT '',
  amount REAL,
  currency TEXT,
  status TEXT NOT NULL DEFAULT 'needs_you' CHECK (status IN ('needs_you','waiting','closed')),
  follow_up_days INTEGER NOT NULL DEFAULT 7,
  agentmail_thread_id TEXT,
  outcome TEXT,
  amount_received REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('out','in')),
  from_addr TEXT NOT NULL DEFAULT '',
  to_addr TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL DEFAULT '',
  explanation TEXT,
  agentmail_message_id TEXT UNIQUE,
  held INTEGER NOT NULL DEFAULT 0,
  at TEXT NOT NULL
);

CREATE TABLE drafts (
  id INTEGER PRIMARY KEY,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('first','reply','follow_up')),
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','sent','rejected')),
  idempotency_key TEXT NOT NULL UNIQUE,
  agentmail_draft_id TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT
);

CREATE TABLE deadlines (
  id INTEGER PRIMARY KEY,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  due_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user',
  warned_at TEXT
);

CREATE TABLE evidence (
  id INTEGER PRIMARY KEY,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  box_file_id TEXT NOT NULL,
  name TEXT NOT NULL,
  added_at TEXT NOT NULL
);

CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX idx_cases_user ON cases(user_id, status);
CREATE INDEX idx_messages_case ON messages(case_id, at);
CREATE INDEX idx_drafts_case ON drafts(case_id, status);
CREATE INDEX idx_deadlines_case ON deadlines(case_id, due_at);
CREATE INDEX idx_events_case ON events(case_id, at);
