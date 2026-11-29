import { iso } from './util.js';

// The doorbells and the 30 minute check start work here. Each kind runs one at a time:
// a call that arrives while it is running does not start a second run, and every run
// holds the Sprite awake until it finishes. Later steps register their work with `on`.
export function createJobs({ db, lease, now = Date.now, log = console.log }) {
  const tasks = { email: [], tick: [] };
  const running = new Map();

  const on = (kind, fn) => tasks[kind].push(fn);

  function ring(kind) {
    if (!tasks[kind]) throw new Error(`unknown check: ${kind}`);
    if (running.has(kind)) return { started: false };
    const run = lease(`followthrough-${kind}`, async () => {
      const id = db.prepare('INSERT INTO job_runs (kind, started_at) VALUES (?, ?)').run(kind, iso(now())).lastInsertRowid;
      let result = 'done';
      for (const fn of tasks[kind]) {
        try { await fn(); } catch (err) { result = 'a part failed'; log(`${kind} check: ${err.message}`); }
      }
      db.prepare('UPDATE job_runs SET finished_at = ?, result = ? WHERE id = ?').run(iso(now()), result, id);
    }, log).catch((err) => log(`${kind} check failed: ${err.message}`))
      .finally(() => running.delete(kind));
    running.set(kind, run);
    return { started: true, done: run };
  }

  return { on, ring, idle: () => Promise.all(running.values()) };
}
