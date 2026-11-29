-- The user's own words, and whether they have confirmed the details pulled from them.
ALTER TABLE cases ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE cases ADD COLUMN details_confirmed INTEGER NOT NULL DEFAULT 0;
-- Dates are suggested from the description and count only once the user confirms them.
ALTER TABLE deadlines ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 0;
-- Proof is kept on the Sprite's disk first and copied to Box when Box is reachable.
ALTER TABLE evidence ADD COLUMN local_path TEXT;
ALTER TABLE evidence ADD COLUMN size INTEGER;
ALTER TABLE evidence ADD COLUMN mime TEXT;
