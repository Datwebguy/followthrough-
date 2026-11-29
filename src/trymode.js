import { iso, randomToken, sha256 } from './util.js';
import { hit } from './ratelimit.js';

const KEEP_MS = 24 * 3600_000;
export const TRY_EXAMPLES = [
  'I cancelled my subscription three months ago, but they are still charging me.',
  'A landlord hasn\'t returned my deposit.',
  'A client hasn\'t paid my invoice.',
  'A seller hasn\'t delivered something I paid for.',
];

// "Try it now": the real writer, for visitors with no account. Nothing is ever sent,
// nothing is linked to anyone, and every run is deleted after 24 hours.
export function createTry({ db, writer, background, now = Date.now, log = console.log }) {
  const prune = () => db.prepare('DELETE FROM try_runs WHERE created_at < ?').run(iso(now() - KEEP_MS));
  const get = (token) => (token ? db.prepare('SELECT * FROM try_runs WHERE id = ?').get(sha256(token)) ?? null : null);
  const set = (id, fields) => {
    const keys = Object.keys(fields);
    db.prepare(`UPDATE try_runs SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => fields[k]), id);
  };
  const allowed = (visitor) => hit(db, `try:visitor:${visitor}`, 6, 3600, now()) && hit(db, 'try:all', 120, 3600, now());

  function start(sentence, name, visitor, given = {}) {
    prune();
    if (!allowed(visitor)) return { limited: true };
    const token = randomToken(18);
    const id = sha256(token);
    db.prepare("INSERT INTO try_runs (id, sentence, name, working, created_at) VALUES (?, ?, ?, 'reading', ?)").run(id, sentence, name, iso(now()));
    background('try-read', async () => {
      try {
        const today = new Date(now()).toISOString().slice(0, 10);
        const read = await writer.extractCase(sentence, today);
        // What the visitor typed in the labelled fields wins over what the writer read.
        const details = { ...read, ...(given.other_party ? { other_party: given.other_party } : {}), ...(given.other_party_email ? { other_party_email: given.other_party_email } : {}) };
        set(id, { details: JSON.stringify(details), working: 'writing' });
        const replyBy = new Date(now() + 14 * 86400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
        const draft = await writer.draftEmail({ kase: { ...details, description: sentence }, deadlines: details.dates.map((d) => ({ label: d.label, due_at: d.date })),
          kind: 'first', userName: name || 'Your name', replyBy });
        set(id, { draft: JSON.stringify(draft), working: null });
      } catch (err) {
        set(id, { working: null, error: "Followthrough couldn't finish this just now. Try again in a minute." });
        throw err;
      }
    });
    return { token };
  }

  function explain(token, reply, visitor) {
    const run = get(token);
    if (!run || run.working || !run.details) return false;
    if (!allowed(visitor)) return 'limited';
    set(run.id, { reply, working: 'explaining', explanation: null, error: null });
    const details = JSON.parse(run.details);
    background('try-explain', async () => {
      try {
        const e = await writer.explainReply({ kase: { ...details, title: details.title }, text: reply });
        set(run.id, { explanation: JSON.stringify(e), working: null });
      } catch (err) {
        set(run.id, { working: null, error: "Followthrough couldn't read that reply just now. Try again in a minute." });
        throw err;
      }
    });
    return true;
  }

  return { start, explain, get };
}
