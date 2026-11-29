// Fixed-window counter kept in the database, so limits survive a pause or restart.
// Returns true while the caller is under the limit.
export function hit(db, key, limit, windowSeconds, nowMs) {
  const window = Math.floor(nowMs / 1000 / windowSeconds);
  db.prepare('DELETE FROM rate_limits WHERE window < ? - 1 AND key = ?').run(window, key);
  const row = db.prepare(`INSERT INTO rate_limits (key, window, count) VALUES (?, ?, 1)
    ON CONFLICT(key, window) DO UPDATE SET count = count + 1 RETURNING count`).get(key, window);
  return row.count <= limit;
}
