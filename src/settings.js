// Small key/value settings kept in the database (addresses and ids, never secrets).
export const getSetting = (db, key) =>
  db.prepare('SELECT value FROM settings WHERE key = ?').pluck().get(key) ?? null;

export const setSetting = (db, key, value) =>
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
