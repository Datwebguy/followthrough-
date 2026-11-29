-- Which sent email a follow-up was already prepared for, so it is prepared once.
ALTER TABLE cases ADD COLUMN follow_up_for TEXT;
-- Every notice sent to the user, so each one goes out at most once.
CREATE TABLE notices (
  key TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  case_id INTEGER REFERENCES cases(id) ON DELETE CASCADE,
  to_addr TEXT NOT NULL,
  subject TEXT NOT NULL,
  text TEXT NOT NULL,
  at TEXT NOT NULL,
  sent_at TEXT,
  tries INTEGER NOT NULL DEFAULT 0
);
