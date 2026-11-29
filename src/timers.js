import { iso } from './util.js';

const DAY = 86400_000;
export const WARN_DAYS = 5;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

// Plain code decides every date here. The writer is only asked to word a follow-up.
export function createTimers({ db, cases, drafts, notify, now = Date.now, log = console.log }) {
  // Cases waiting past their follow-up day with no reply since the last email get a follow-up, once per email.
  async function followUps() {
    const due = db.prepare(`SELECT c.* FROM cases c WHERE c.status = 'waiting' AND c.last_sent_at IS NOT NULL
      AND (c.follow_up_for IS NULL OR c.follow_up_for != c.last_sent_at)
      AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.case_id = c.id AND m.direction = 'in' AND m.at > c.last_sent_at)
      AND NOT EXISTS (SELECT 1 FROM drafts d WHERE d.case_id = c.id AND d.status IN ('pending','approved'))`).all()
      .filter((c) => Date.parse(c.last_sent_at) + c.follow_up_days * DAY <= now());
    for (const c of due) {
      db.prepare('UPDATE cases SET follow_up_for = ? WHERE id = ?').run(c.last_sent_at, c.id);
      try {
        await drafts.prepare(c.user_id, c.id, 'follow_up');
        cases.event(c.id, 'follow_up_ready', `No reply after ${c.follow_up_days} days. A follow-up is ready for you.`);
        await notify(c, `follow-up:${c.id}:${c.last_sent_at}`, `No reply yet: ${c.title}`,
          `${c.other_party || 'They'} haven't replied in ${c.follow_up_days} days. A follow-up email is ready for you to check and approve.`);
      } catch (err) {
        db.prepare('UPDATE cases SET follow_up_for = NULL WHERE id = ?').run(c.id); // try again next check
        log(`follow-up for case ${c.id} not ready: ${err.message}`);
      }
    }
    return due.length;
  }

  // Confirmed dates within the warning window are announced once.
  async function deadlines() {
    const today = dayOf(now());
    const soon = dayOf(now() + WARN_DAYS * DAY);
    const rows = db.prepare(`SELECT d.*, c.user_id, c.title, c.id AS cid FROM deadlines d JOIN cases c ON c.id = d.case_id
      WHERE d.confirmed = 1 AND d.warned_at IS NULL AND c.status != 'closed' AND substr(d.due_at, 1, 10) BETWEEN ? AND ?`).all(today, soon);
    for (const d of rows) {
      const left = daysBetween(today, d.due_at.slice(0, 10));
      const when = left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`;
      const kase = db.prepare('SELECT * FROM cases WHERE id = ?').get(d.case_id);
      db.prepare('UPDATE deadlines SET warned_at = ? WHERE id = ?').run(iso(now()), d.id);
      db.prepare("UPDATE cases SET status = 'needs_you', updated_at = ? WHERE id = ? AND status != 'closed'").run(iso(now()), d.case_id);
      cases.event(d.case_id, 'deadline_warned', `${d.label}: ${when}.`);
      await notify(kase, `deadline:${d.id}`, `${d.label} ${when}: ${kase.title}`, `${d.label} is ${when} (${d.due_at.slice(0, 10)}). Open the case to see the next step.`);
    }
    return rows.length;
  }

  return { followUps, deadlines };
}
