-- The writer works in the background; the page shows what it is doing and refreshes.
ALTER TABLE cases ADD COLUMN working TEXT;      -- 'reading' or 'writing' while the writer is busy
ALTER TABLE cases ADD COLUMN work_error TEXT;   -- a plain sentence when the last try failed
