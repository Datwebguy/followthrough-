import { sha256, randomToken, randomCode, safeEqual, iso } from './util.js';
import { hit } from './ratelimit.js';
import { getSetting } from './settings.js';

export const LINK_MINUTES = 15;
const LINK_MS = LINK_MINUTES * 60_000;
const SESSION_MS = 30 * 24 * 3600_000;
const MAX_WRONG_CODES = 5;
const EMAILS_PER_HOUR = 3;       // per address
const REQUESTS_PER_HOUR_IP = 10; // per visitor
const REQUESTS_PER_HOUR_ALL = 20;
const TRIES_PER_HOUR_IP = 20;

export function normaliseEmail(value) {
  const s = String(value ?? '').trim().toLowerCase();
  return s.length <= 254 && /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(s) ? s : null;
}

// Sign-in by email code or one-time link. Only the address saved as the owner can sign in.
// Codes, links and sessions are stored only as SHA-256 hashes.
export function createAuth({ db, now = Date.now }) {
  const owner = () => normaliseEmail(getSetting(db, 'owner_email'));

  // Returns what to email, or null. The caller shows the same page either way,
  // so nobody can learn which address is allowed.
  function startSignIn(emailInput, visitor = 'unknown') {
    const t = now();
    const email = normaliseEmail(emailInput);
    if (!hit(db, `signin:visitor:${visitor}`, REQUESTS_PER_HOUR_IP, 3600, t)) return null;
    if (!hit(db, 'signin:all', REQUESTS_PER_HOUR_ALL, 3600, t)) return null;
    const allowed = owner();
    if (!email || !allowed || email !== allowed) return null;

    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email)
      ?? { id: db.prepare('INSERT INTO users (email, created_at) VALUES (?, ?)').run(email, iso(t)).lastInsertRowid };
    const recent = db.prepare('SELECT COUNT(*) FROM sign_in_links WHERE user_id = ? AND created_at > ?')
      .pluck().get(user.id, iso(t - 3600_000));
    if (recent >= EMAILS_PER_HOUR) return null;

    const token = randomToken();
    const code = randomCode();
    db.prepare(`INSERT INTO sign_in_links (token_hash, user_id, expires_at, created_at, code_hash)
      VALUES (?, ?, ?, ?, ?)`).run(sha256(token), user.id, iso(t + LINK_MS), iso(t), sha256(`${email}:${code}`));
    return { to: email, token, code };
  }

  function consume(row) {
    // Marks a link used; only the first caller wins.
    return db.prepare('UPDATE sign_in_links SET used_at = ? WHERE token_hash = ? AND used_at IS NULL')
      .run(iso(now()), row.token_hash).changes === 1;
  }

  function verifyToken(token) {
    if (!token) return null;
    const row = db.prepare('SELECT * FROM sign_in_links WHERE token_hash = ?').get(sha256(token));
    if (!row || row.used_at || Date.parse(row.expires_at) <= now()) return null;
    if (!consume(row)) return null;
    db.prepare('UPDATE sign_in_links SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(iso(now()), row.user_id);
    return newSession(row.user_id);
  }

  function verifyCode(emailInput, codeInput, visitor = 'unknown') {
    const t = now();
    if (!hit(db, `signin:tries:${visitor}`, TRIES_PER_HOUR_IP, 3600, t)) return null;
    const email = normaliseEmail(emailInput);
    const code = String(codeInput ?? '').replace(/\D/g, '');
    const allowed = owner();
    if (!email || !allowed || email !== allowed || code.length !== 6) return null;
    // Every code sent in the last 15 minutes and not yet used still works, so asking
    // for a new one doesn't break the code already in the inbox.
    const live = db.prepare(`SELECT l.* FROM sign_in_links l JOIN users u ON u.id = l.user_id
      WHERE u.email = ? AND l.used_at IS NULL AND l.expires_at > ? ORDER BY l.created_at DESC`)
      .all(email, iso(t));
    if (!live.length) return null;
    // Wrong guesses are counted on every live code, so five wrong tries void them all.
    const wrong = Math.max(...live.map((r) => r.attempts)) + 1;
    if (wrong > MAX_WRONG_CODES) return null;
    const row = live.find((r) => safeEqual(r.code_hash, sha256(`${email}:${code}`)));
    if (!row) {
      for (const r of live) {
        db.prepare('UPDATE sign_in_links SET attempts = ? WHERE token_hash = ?').run(wrong, r.token_hash);
        if (wrong >= MAX_WRONG_CODES) consume(r);
      }
      return null;
    }
    if (!consume(row)) return null;
    // Signed in: any other code or link still waiting in the inbox stops working.
    db.prepare('UPDATE sign_in_links SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(iso(t), row.user_id);
    return newSession(row.user_id);
  }

  function newSession(userId) {
    const t = now();
    const token = randomToken();
    const csrf = randomToken(16);
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(iso(t));
    db.prepare('INSERT INTO sessions (id, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)')
      .run(sha256(token), userId, csrf, iso(t + SESSION_MS));
    return { token, maxAgeSeconds: SESSION_MS / 1000 };
  }

  function getSession(token) {
    if (!token) return null;
    const row = db.prepare(`SELECT s.csrf_token AS csrf, s.expires_at, u.id AS userId, u.email
      FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`).get(sha256(token));
    return row && Date.parse(row.expires_at) > now() ? row : null;
  }

  function endSession(token) {
    if (token) db.prepare('DELETE FROM sessions WHERE id = ?').run(sha256(token));
  }

  return { startSignIn, verifyToken, verifyCode, getSession, endSession };
}
