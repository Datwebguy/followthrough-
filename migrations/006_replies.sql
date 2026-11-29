-- What the writer made of a reply, and mail already looked at that belongs to no case.
ALTER TABLE messages ADD COLUMN next_step TEXT;
ALTER TABLE messages ADD COLUMN needs_reply INTEGER NOT NULL DEFAULT 0;
CREATE TABLE seen_mail (
  message_id TEXT PRIMARY KEY,
  at TEXT NOT NULL
);
