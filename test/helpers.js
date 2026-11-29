import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { createJobs } from '../src/jobs.js';
import { setSetting } from '../src/settings.js';
import { validateCase } from '../src/writer.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Test fixtures only. Nothing here exists in the product.
export const OWNER = 'owner@example.test';
export const STRANGER = 'stranger@example.test';

export function makeApp({ owner = OWNER, publicUrl = 'https://app.example.test', extracted = null, writerFails = false, draftFails = false, sendResult = null } = {}) {
  const clock = { t: Date.parse('2026-12-01T09:00:00Z') };
  const now = () => clock.t;
  const db = openDb(':memory:');
  if (owner) setSetting(db, 'owner_email', owner);
  if (publicUrl) setSetting(db, 'public_url', publicUrl);
  const mails = [];
  const sends = [];
  const notices = [];
  let sendCount = 0;
  const mailer = {
    send: async (m) => {
      if (m.subject === 'Your Followthrough sign-in') { mails.push(m); return {}; }
      if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(m.to)) { notices.push(m); return { message_id: `<n${notices.length}@test>` }; } // notices to a user themself
      sends.push(m);
      if (sendResult) { const r = sendResult(m, sends.length); if (r instanceof Error) throw r; if (r) return r; }
      sendCount++;
      return { message_id: `<m${sendCount}@test>`, thread_id: `t${sendCount}` };
    },
    reply: async (m) => { sends.push({ ...m, reply: true }); sendCount++; return { message_id: `<m${sendCount}@test>`, thread_id: 't1' }; },
    // A pretend inbox for tests: newest first, like AgentMail.
    list: async () => inbox.map(({ full, ...m }) => m),
    get: async (id) => inbox.find((m) => m.message_id === id)?.full ?? null,
  };
  const inbox = [];
  const leases = [];
  const lease = async (purpose, fn) => { leases.push({ purpose, open: true }); const l = leases.at(-1); try { return await fn(); } finally { l.open = false; } };
  const jobs = createJobs({ db, lease, now, log: () => {} });
  const writerCalls = [];
  const writer = {
    extractCase: async (sentence, today) => {
      writerCalls.push({ sentence, today });
      if (writerFails) throw new Error('down');
      return validateCase(extracted ?? { title: 'Test case', category: 'refunds', dates: [] }, sentence);
    },
    explainReply: async ({ text }) => {
      writerCalls.push({ explain: text });
      if (writerFails) throw new Error('down');
      return { said: 'They say the refund is on its way.', next_step: 'Wait for the refund.', needs_reply: /reply please/i.test(text) };
    },
    draftEmail: async (args) => {
      writerCalls.push({ draft: args });
      if (writerFails || draftFails) throw new Error('down');
      return { subject: `About ${args.kase.title}`, body: `Hello,\n\nPlease reply by ${args.replyBy}.\n\n${args.userName}`, reason: 'It asks clearly for what is owed.' };
    },
  };
  const uploadsDir = mkdtempSync(join(tmpdir(), 'ft-up-'));
  const app = createApp({ db, jobs, mailer, lease, writer, uploadsDir, now, log: () => {} });
  return { app, db, clock, mails, sends, notices, leases, jobs, writer, writerCalls, uploadsDir, inbox };
}

export const tick = () => new Promise((r) => setImmediate(r));

const cookieValue = (res, name) => {
  for (const line of res.headers.getSetCookie()) if (line.startsWith(`${name}=`)) return line.split(';')[0].slice(name.length + 1);
  return null;
};

// Opens the sign-in page and returns what a browser would send back with the form.
export async function openForm(app) {
  const res = await app.request('/signin');
  const formCookie = cookieValue(res, '__Host-ft-form');
  return { csrf: formCookie, cookie: `__Host-ft-form=${formCookie}` };
}

export async function post(app, path, fields, cookie = '') {
  return app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) },
    body: new URLSearchParams(fields).toString(),
  });
}

export async function requestCode(ctx, email = OWNER) {
  const form = await openForm(ctx.app);
  const res = await post(ctx.app, '/signin', { email, csrf: form.csrf }, form.cookie);
  await tick(); await tick();
  return { res, form, mail: ctx.mails.at(-1) };
}

export async function signIn(ctx, email = OWNER) {
  const { form, mail } = await requestCode(ctx, email);
  const code = mail.text.match(/\b(\d{6})\b/)[1];
  const res = await post(ctx.app, '/signin/code', { email, code, csrf: form.csrf }, form.cookie);
  const session = cookieValue(res, '__Host-ft');
  return { res, session, cookie: `__Host-ft=${session}` };
}

export { cookieValue };

// Signs in and returns the cookie plus the CSRF token the pages carry.
export async function signedIn(ctx, email = OWNER) {
  const { cookie } = await signIn(ctx, email);
  const html = await (await ctx.app.request('/', { headers: { cookie } })).text();
  return { cookie, csrf: html.match(/name="csrf" value="([^"]+)"/)[1] };
}

export async function postMultipart(app, path, fields, files, cookie) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  for (const f of files) fd.append('proof', f);
  return app.request(path, { method: 'POST', headers: { cookie }, body: fd });
}
