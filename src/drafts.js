import { iso, randomToken } from './util.js';

const isEmail = (s) => /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(s ?? '');
const newKey = () => `ft-${randomToken(18).replace(/[^A-Za-z0-9_-]/g, '')}`;
const REPLY_DAYS = 14;
export const SENDS_PER_DAY = 20; // emails a person can send in 24 hours

// The approval gate. A draft goes out only when its owner approves it, and at most once:
// the database moves it from "pending" to "approved" in one step that only one request can win,
// and AgentMail's Idempotency-Key stops a repeated send call from sending again.
export function createDrafts({ db, cases, writer, mailer, now = Date.now, log = console.log }) {
  const sending = new Set();

  const forCase = (caseId) => db.prepare('SELECT * FROM drafts WHERE case_id = ? ORDER BY id DESC').all(caseId);
  const pendingFor = (caseId) => db.prepare("SELECT * FROM drafts WHERE case_id = ? AND status IN ('pending','approved') ORDER BY id DESC LIMIT 1").get(caseId) ?? null;
  const owned = (userId, id) => db.prepare(`SELECT d.* FROM drafts d JOIN cases c ON c.id = d.case_id
    WHERE d.id = ? AND c.user_id = ?`).get(id, userId) ?? null;
  const user = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);

  // Asks the writer for a draft. Dates are worked out here, in code.
  async function prepare(userId, caseId, kind) {
    const kase = cases.get(userId, caseId);
    if (!kase) throw new Error('no such case');
    if (pendingFor(caseId)) return pendingFor(caseId);
    const u = user(userId);
    if (!u.name) throw new Error('needs a name');
    const replyBy = new Date(now() + REPLY_DAYS * 86400_000)
      .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const history = db.prepare('SELECT direction, text FROM messages WHERE case_id = ? ORDER BY at').all(caseId);
    const d = await writer.draftEmail({ kase, deadlines: cases.deadlines(caseId).filter((x) => x.confirmed), kind, userName: u.name, replyBy, history });
    const id = db.prepare(`INSERT INTO drafts (case_id, kind, subject, body, reason, status, idempotency_key, to_addr, created_at)
      VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)`).run(caseId, kind, d.subject, d.body, d.reason, newKey(), kase.other_party_email, iso(now())).lastInsertRowid;
    db.prepare("UPDATE cases SET status = 'needs_you', updated_at = ? WHERE id = ? AND status != 'closed'").run(iso(now()), caseId);
    cases.event(caseId, 'draft_ready', { first: 'An email is ready for you to check.', follow_up: 'A follow-up email is ready for you to check.', reply: 'A reply is ready for you to check.' }[kind]);
    return db.prepare('SELECT * FROM drafts WHERE id = ?').get(id);
  }

  function edit(userId, id, { subject, body }) {
    const d = owned(userId, id);
    if (!d || d.status !== 'pending') return false;
    const s = String(subject ?? '').replace(/\s+/g, ' ').trim().slice(0, 150);
    const b = String(body ?? '').replace(/\r\n/g, '\n').trim().slice(0, 6000);
    if (!s || b.length < 2) return false;
    db.prepare("UPDATE drafts SET subject = ?, body = ? WHERE id = ? AND status = 'pending'").run(s, b, id);
    cases.event(d.case_id, 'draft_edited', 'You edited the email.');
    return true;
  }

  function reject(userId, id) {
    const d = owned(userId, id);
    if (!d || d.status !== 'pending') return false;
    db.prepare("UPDATE drafts SET status = 'rejected', decided_at = ? WHERE id = ? AND status = 'pending'").run(iso(now()), id);
    cases.event(d.case_id, 'draft_rejected', 'You dropped the email.');
    return true;
  }

  // Approve and send. Returns 'sent', 'already', 'not_sent' or 'unsure'.
  async function approve(userId, id) {
    const d = owned(userId, id);
    if (!d) return 'missing';
    const kase = cases.get(userId, d.case_id);
    if (!isEmail(kase.other_party_email)) return 'no_address';
    const sentToday = db.prepare(`SELECT COUNT(*) FROM drafts d JOIN cases c ON c.id = d.case_id
      WHERE c.user_id = ? AND d.status IN ('sent','approved') AND d.decided_at > ?`).pluck().get(userId, iso(now() - 86400_000));
    if (sentToday >= SENDS_PER_DAY) {
      db.prepare('UPDATE drafts SET error = ? WHERE id = ?').run("You've sent the most emails allowed today. It will be ready to send tomorrow.", id);
      return 'limit';
    }
    const won = db.prepare(`UPDATE drafts SET status = 'approved', decided_at = ?, to_addr = ?, error = NULL
      WHERE id = ? AND status = 'pending'`).run(iso(now()), kase.other_party_email, id).changes === 1;
    if (!won) return d.status === 'sent' ? 'already' : 'already';
    cases.event(d.case_id, 'approved', 'You approved the email.');
    return send(id);
  }

  // Sends an approved draft. Also used to finish a send whose result was unclear,
  // with the same Idempotency-Key, so it can never go out twice.
  async function send(id) {
    if (sending.has(id)) return 'already';
    sending.add(id);
    try {
      const d = db.prepare('SELECT * FROM drafts WHERE id = ?').get(id);
      if (d.status !== 'approved') return d.status === 'sent' ? 'already' : 'not_sent';
      try {
        // Replies and follow-ups stay in the same conversation, but only by answering a message that
        // came from the address on the case. Mail from any other address is never answered directly:
        // a new email goes to the case's address instead.
        const answerTo = d.kind === 'first' ? null : db.prepare(`SELECT agentmail_message_id FROM messages
          WHERE case_id = ? AND direction = 'in' AND held = 0 AND lower(from_addr) = lower(?) AND agentmail_message_id IS NOT NULL
          ORDER BY at DESC LIMIT 1`).pluck().get(d.case_id, d.to_addr);
        const res = answerTo
          ? await mailer.reply({ messageId: answerTo, text: d.body, idempotencyKey: d.idempotency_key })
          : await mailer.send({ to: d.to_addr, subject: d.kind === 'first' || /^re:/i.test(d.subject) ? d.subject : `Re: ${d.subject}`, text: d.body, idempotencyKey: d.idempotency_key });
        const t = iso(now());
        db.transaction(() => {
          db.prepare("UPDATE drafts SET status = 'sent', sent_message_id = ?, error = NULL WHERE id = ?").run(res?.message_id ?? null, id);
          db.prepare(`UPDATE cases SET status = 'waiting', last_sent_at = ?, updated_at = ?,
            agentmail_thread_id = COALESCE(agentmail_thread_id, ?) WHERE id = ?`).run(t, t, res?.thread_id ?? null, d.case_id);
          db.prepare(`INSERT OR IGNORE INTO messages (case_id, direction, from_addr, to_addr, subject, text, agentmail_message_id, at)
            VALUES (?, 'out', '', ?, ?, ?, ?, ?)`).run(d.case_id, d.to_addr, d.subject, d.body, res?.message_id ?? null, t);
          cases.event(d.case_id, 'sent', `Sent to ${d.to_addr}.`);
        })();
        return 'sent';
      } catch (err) {
        const status = err.status ?? 0;
        // A refusal (4xx other than 409 and 429) means nothing went out. Anything else might have.
        if (status >= 400 && status < 500 && status !== 409 && status !== 429) {
          db.prepare("UPDATE drafts SET status = 'pending', idempotency_key = ?, error = ? WHERE id = ?")
            .run(newKey(), 'The email service refused it, so nothing was sent. Check the address and try again.', id);
          cases.event(d.case_id, 'not_sent', 'The email was not sent.');
          log(`send refused for draft ${id}: ${status}`);
          return 'not_sent';
        }
        db.prepare('UPDATE drafts SET error = ? WHERE id = ?')
          .run("Sending didn't finish. Try again: it will not send twice.", id);
        log(`send unclear for draft ${id}: ${status || err.message}`);
        return 'unsure';
      }
    } finally {
      sending.delete(id);
    }
  }

  async function retry(userId, id) {
    const d = owned(userId, id);
    if (!d) return 'missing';
    return d.status === 'approved' ? send(id) : (d.status === 'sent' ? 'already' : 'not_sent');
  }

  return { prepare, edit, reject, approve, retry, forCase, pendingFor, owned };
}
