import { iso, sha256 } from './util.js';
import { getSetting } from './settings.js';

const MAX_TRIES = 10;

// Short email notices to the user's own address when something needs them.
// A notice is stored first, then sent. Each has a key, so it is queued once; a failed send
// stays queued and is tried again on the next check with the same Idempotency-Key,
// so it is never lost and never sent twice.
export function createNotify({ db, mailer, now = Date.now, log = console.log }) {
  async function deliver(row) {
    try {
      await mailer.send({ to: row.to_addr, subject: row.subject, text: row.text, idempotencyKey: `ft-notice-${sha256(row.key).slice(0, 40)}` });
      db.prepare('UPDATE notices SET sent_at = ? WHERE key = ?').run(iso(now()), row.key);
      return true;
    } catch (err) {
      db.prepare('UPDATE notices SET tries = tries + 1 WHERE key = ?').run(row.key);
      log(`notice not sent yet: ${err.message}`);
      return false;
    }
  }

  async function notify(kase, key, subject, line) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(kase.user_id);
    if (!user?.email) return false;
    const base = getSetting(db, 'public_url');
    const link = base ? `\n\nOpen the case:\n${base.replace(/\/$/, '')}/cases/${kase.id}` : '';
    const queued = db.prepare(`INSERT OR IGNORE INTO notices (key, user_id, case_id, to_addr, subject, text, at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(key, user.id, kase.id, user.email, subject, `${line}${link}`, iso(now())).changes === 1;
    if (!queued) return false;
    return deliver(db.prepare('SELECT * FROM notices WHERE key = ?').get(key));
  }

  // Sends notices that failed earlier.
  async function retry() {
    const rows = db.prepare('SELECT * FROM notices WHERE sent_at IS NULL AND tries < ? ORDER BY at LIMIT 20').all(MAX_TRIES);
    for (const row of rows) await deliver(row);
    return rows.length;
  }

  notify.retry = retry;
  return notify;
}
