-- What happened on the last send attempt, in plain words, and the message it became.
ALTER TABLE drafts ADD COLUMN error TEXT;
ALTER TABLE drafts ADD COLUMN sent_message_id TEXT;
ALTER TABLE drafts ADD COLUMN to_addr TEXT NOT NULL DEFAULT '';
ALTER TABLE cases ADD COLUMN last_sent_at TEXT;
