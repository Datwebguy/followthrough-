import { iso } from './util.js';

const addressOf = (from) => (String(from ?? '').match(/<([^>]+)>/)?.[1] ?? String(from ?? '')).trim().toLowerCase();

// Reads new mail through the connector. Called by the email doorbell and the 30 minute check,
// never with anything from the request. Every reply is untrusted data.
export function createMailSync({ db, mailer, writer, cases, drafts, now = Date.now, log = console.log, notify = async () => {} }) {
  const seen = (id) => db.prepare('SELECT 1 FROM seen_mail WHERE message_id = ? UNION SELECT 1 FROM messages WHERE agentmail_message_id = ?').get(id, id);
  const markSeen = (id) => db.prepare('INSERT OR IGNORE INTO seen_mail (message_id, at) VALUES (?, ?)').run(id, iso(now()));

  const tried = new Set();
  async function explain(msg) {
    tried.add(msg.id);
    const kase = db.prepare('SELECT * FROM cases WHERE id = ?').get(msg.case_id);
    try {
      const e = await writer.explainReply({ kase, text: msg.text });
      db.prepare('UPDATE messages SET explanation = ?, next_step = ?, needs_reply = ? WHERE id = ?').run(e.said, e.next_step, e.needs_reply ? 1 : 0, msg.id);
      if (e.needs_reply && !drafts.pendingFor(kase.id)) await drafts.prepare(kase.user_id, kase.id, 'reply');
    } catch (err) {
      log(`reply ${msg.id} not explained yet: ${err.message}`);
    }
  }

  async function sync() {
    tried.clear();
    const list = (await mailer.list(50)).slice().reverse(); // oldest first
    let added = 0;
    for (const m of list) {
      const id = m.message_id;
      if (!id || seen(id)) continue;
      const labels = m.labels ?? [];
      if (labels.includes('sent')) { markSeen(id); continue; }
      const kase = m.thread_id ? db.prepare('SELECT * FROM cases WHERE agentmail_thread_id = ?').get(m.thread_id) : null;
      if (!kase) { markSeen(id); continue; } // mail that belongs to no case is left alone
      const at = m.timestamp ?? iso(now());
      const from = addressOf(m.from);
      // Agent Armor held it: keep a note, never read it with the writer.
      if (labels.includes('agent-armor-held')) {
        db.prepare(`INSERT OR IGNORE INTO messages (case_id, direction, from_addr, to_addr, subject, text, agentmail_message_id, held, at)
          VALUES (?, 'in', ?, '', ?, '', ?, 1, ?)`).run(kase.id, from, m.subject ?? '', id, at);
        cases.event(kase.id, 'reply_held', 'A reply arrived and is held for review.');
        db.prepare("UPDATE cases SET status = 'needs_you', updated_at = ? WHERE id = ? AND status != 'closed'").run(iso(now()), kase.id);
        added++;
        continue;
      }
      const full = await mailer.get(id, m.thread_id);
      const text = String(full?.extracted_text || full?.text || m.preview || '').replace(/\r\n/g, '\n').trim().slice(0, 20000);
      const row = db.prepare(`INSERT OR IGNORE INTO messages (case_id, direction, from_addr, to_addr, subject, text, agentmail_message_id, at)
        VALUES (?, 'in', ?, '', ?, ?, ?, ?)`).run(kase.id, from, full?.subject ?? m.subject ?? '', text, id, at);
      if (!row.changes) continue;
      db.prepare("UPDATE cases SET status = 'needs_you', updated_at = ? WHERE id = ? AND status != 'closed'").run(iso(now()), kase.id);
      cases.event(kase.id, 'reply_in', `${kase.other_party || 'They'} replied.`);
      added++;
      await explain(db.prepare('SELECT * FROM messages WHERE id = ?').get(row.lastInsertRowid));
      await notify(kase, 'reply').catch((err) => log(`notice not sent: ${err.message}`));
    }
    // Replies the writer couldn't explain last time get another go.
    for (const msg of db.prepare("SELECT * FROM messages WHERE direction = 'in' AND held = 0 AND explanation IS NULL ORDER BY at LIMIT 3").all()) {
      if (!tried.has(msg.id)) await explain(msg);
    }
    return added;
  }

  return { sync };
}
