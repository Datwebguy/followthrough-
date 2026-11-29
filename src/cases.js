import { iso } from './util.js';
import { CATEGORIES, isDate } from './writer.js';

const isEmail = (s) => /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(s);

// Every read and write is scoped to the signed-in user, so one person never sees another's case.
export function createCases({ db, now = Date.now }) {
  const event = (caseId, kind, detail = '') =>
    db.prepare('INSERT INTO events (case_id, kind, detail, at) VALUES (?, ?, ?, ?)').run(caseId, kind, detail, iso(now()));

  function create(userId, sentence, d) {
    const t = iso(now());
    return db.transaction(() => {
      const id = db.prepare(`INSERT INTO cases (user_id, title, other_party, other_party_email, category, what_is_owed,
        amount, currency, status, description, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'needs_you', ?, ?, ?)`)
        .run(userId, d.title, d.other_party, d.other_party_email, d.category, d.what_is_owed, d.amount, d.currency, sentence, t, t)
        .lastInsertRowid;
      for (const x of d.dates) {
        db.prepare("INSERT INTO deadlines (case_id, label, due_at, source, confirmed) VALUES (?, ?, ?, 'from your description', 0)")
          .run(id, x.label, x.date);
      }
      event(id, 'created', 'You described the situation.');
      return Number(id);
    })();
  }

  // A case starts from the user's words alone; the details arrive when the writer has read them.
  function start(userId, sentence) {
    const t = iso(now());
    const title = sentence.replace(/\s+/g, ' ').trim().slice(0, 60);
    const id = db.prepare(`INSERT INTO cases (user_id, title, category, status, description, working, created_at, updated_at)
      VALUES (?, ?, 'correspondence', 'needs_you', ?, 'reading', ?, ?)`).run(userId, title, sentence, t, t).lastInsertRowid;
    event(id, 'created', 'You described the situation.');
    return Number(id);
  }

  // Fills in what the writer read, unless the user has already confirmed their own details.
  function applyReading(id, d) {
    db.transaction(() => {
      const c = db.prepare('SELECT details_confirmed FROM cases WHERE id = ?').get(id);
      if (!c || c.details_confirmed) return;
      db.prepare(`UPDATE cases SET title = ?, other_party = ?, other_party_email = ?, category = ?, what_is_owed = ?,
        amount = ?, currency = ?, updated_at = ? WHERE id = ?`)
        .run(d.title, d.other_party, d.other_party_email, d.category, d.what_is_owed, d.amount, d.currency, iso(now()), id);
      db.prepare('DELETE FROM deadlines WHERE case_id = ? AND confirmed = 0').run(id);
      for (const x of d.dates) {
        db.prepare("INSERT INTO deadlines (case_id, label, due_at, source, confirmed) VALUES (?, ?, ?, 'from your description', 0)")
          .run(id, x.label, x.date);
      }
    })();
  }

  const setWorking = (id, working, error = null) =>
    db.prepare('UPDATE cases SET working = ?, work_error = ? WHERE id = ?').run(working, error, id);

  const get = (userId, id) => db.prepare('SELECT * FROM cases WHERE id = ? AND user_id = ?').get(id, userId) ?? null;
  const list = (userId) => db.prepare(`SELECT c.*, (SELECT MAX(at) FROM messages m WHERE m.case_id = c.id AND m.direction = 'in') AS last_reply_at
    FROM cases c WHERE c.user_id = ? ORDER BY c.updated_at DESC`).all(userId);
  const deadlines = (caseId) => db.prepare('SELECT * FROM deadlines WHERE case_id = ? ORDER BY due_at').all(caseId);
  const evidence = (caseId) => db.prepare('SELECT * FROM evidence WHERE case_id = ? ORDER BY added_at').all(caseId);
  const events = (caseId) => db.prepare('SELECT * FROM events WHERE case_id = ? ORDER BY id DESC').all(caseId);
  const evidenceItem = (userId, caseId, id) => db.prepare(`SELECT e.* FROM evidence e JOIN cases c ON c.id = e.case_id
    WHERE e.id = ? AND e.case_id = ? AND c.user_id = ?`).get(id, caseId, userId) ?? null;

  function addEvidence(caseId, f) {
    const id = db.prepare(`INSERT INTO evidence (case_id, box_file_id, name, local_path, size, mime, added_at)
      VALUES (?, '', ?, ?, ?, ?, ?)`).run(caseId, f.name, f.local_path, f.size, f.mime, iso(now())).lastInsertRowid;
    event(caseId, 'proof_added', `Proof added: ${f.name}`);
    return Number(id);
  }

  // Checks the user's edits in code. Returns { errors } or saves and returns { ok: true }.
  function saveDetails(userId, id, form, extraErrors = []) {
    const c = get(userId, id);
    if (!c) return { errors: ['That case could not be found.'] };
    const s = (k, max) => String(form[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
    const errors = [...extraErrors];
    const title = s('title', 80);
    if (!title) errors.push('Give the case a short title.');
    const email = s('other_party_email', 254).toLowerCase();
    if (email && !isEmail(email)) errors.push("Their email address doesn't look right.");
    const category = CATEGORIES.includes(form.category) ? form.category : null;
    if (!category) errors.push('Pick a category.');
    const amountText = s('amount', 20).replace(/,/g, '');
    const amount = amountText === '' ? null : Number(amountText);
    if (amount !== null && !(Number.isFinite(amount) && amount >= 0)) errors.push('The amount should be a number, like 49.99.');
    const currency = s('currency', 20).toUpperCase();
    if (currency && !/^[A-Z]{3}$/.test(currency)) errors.push('The currency should be three letters, like GBP or USD.');
    const followText = s('follow_up_days', 3);
    const follow = followText === '' ? null : Number(followText);
    if (follow !== null && !(Number.isInteger(follow) && follow >= 1 && follow <= 60)) errors.push('Follow up after 1 to 60 days.');
    const rows = [];
    for (let i = 0; i < 10; i++) {
      const label = s(`deadline_label_${i}`, 80);
      const date = s(`deadline_date_${i}`, 10);
      if (!label && !date) continue;
      if (!label || !isDate(date)) { errors.push('Each date needs a description and a valid date.'); break; }
      rows.push({ label, date });
    }
    if (errors.length) return { errors };
    const t = iso(now());
    db.transaction(() => {
      db.prepare(`UPDATE cases SET title = ?, other_party = ?, other_party_email = ?, category = ?, what_is_owed = ?,
        amount = ?, currency = ?, follow_up_days = COALESCE(?, follow_up_days), details_confirmed = 1, updated_at = ? WHERE id = ?`)
        .run(title, s('other_party', 120), email, category, s('what_is_owed', 200), amount, amount === null ? null : (currency || null), follow, t, id);
      const kept = new Map(deadlines(id).map((d) => [`${d.label}|${d.due_at}`, d]));
      db.prepare('DELETE FROM deadlines WHERE case_id = ?').run(id);
      for (const r of rows) {
        const old = kept.get(`${r.label}|${r.date}`);
        db.prepare('INSERT INTO deadlines (case_id, label, due_at, source, confirmed, warned_at) VALUES (?, ?, ?, ?, 1, ?)')
          .run(id, r.label, r.date, old?.source ?? 'you', old?.warned_at ?? null);
      }
      event(id, 'details_confirmed', c.details_confirmed ? 'You updated the details.' : 'You confirmed the details.');
    })();
    return { ok: true };
  }

  // What has come back on closed cases, per currency.
  const gotBack = (userId) => db.prepare(`SELECT currency, SUM(amount_received) AS total FROM cases
    WHERE user_id = ? AND status = 'closed' AND amount_received > 0 GROUP BY currency`).all(userId);

  // Records the outcome. Code checks the amount; pending emails are dropped so nothing goes out after.
  function close(userId, id, form) {
    const c = get(userId, id);
    if (!c) return { errors: ['That case could not be found.'] };
    const result = { got: 'You got what you were waiting for.', part: 'You got part of it.', none: 'It ended without it.' }[form.result];
    if (!result) return { errors: ['Choose how it ended.'] };
    const note = String(form.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const text = String(form.amount_received ?? '').replace(/,/g, '').trim();
    const received = text === '' ? null : Number(text);
    if (received !== null && !(Number.isFinite(received) && received >= 0)) return { errors: ['The amount should be a number, like 49.99.'] };
    const cur = String(form.currency_received ?? '').trim().toUpperCase();
    if (received !== null && !/^[A-Z]{3}$/.test(cur)) return { errors: ['Add the currency, three letters like USD.'] };
    const t = iso(now());
    db.transaction(() => {
      db.prepare(`UPDATE cases SET status = 'closed', outcome = ?, amount_received = ?, currency = COALESCE(?, currency), closed_at = ?, updated_at = ?, working = NULL WHERE id = ?`)
        .run(note ? `${result} ${note}` : result, received, received === null ? null : cur, t, t, id);
      db.prepare("UPDATE drafts SET status = 'rejected', decided_at = ? WHERE case_id = ? AND status = 'pending'").run(t, id);
      event(id, 'closed', note ? `${result} ${note}` : result);
    })();
    return { ok: true };
  }

  function reopen(userId, id) {
    const c = get(userId, id);
    if (!c || c.status !== 'closed') return false;
    db.prepare("UPDATE cases SET status = 'needs_you', closed_at = NULL, updated_at = ? WHERE id = ?").run(iso(now()), id);
    event(id, 'reopened', 'You reopened the case.');
    return true;
  }

  // Removes the case and everything under it. Returns the proof files to delete from disk.
  function remove(userId, id) {
    const c = get(userId, id);
    if (!c) return null;
    const files = evidence(id).map((e) => e.local_path).filter(Boolean);
    db.prepare('DELETE FROM cases WHERE id = ? AND user_id = ?').run(id, userId);
    return files;
  }

  return { create, close, reopen, remove, start, applyReading, setWorking, get, list, deadlines, evidence, evidenceItem, events, addEvidence, saveDetails, gotBack, event };
}
