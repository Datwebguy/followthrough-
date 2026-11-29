import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, signedIn, post, postMultipart } from './helpers.js';

const EXTRACTED = { title: 'Gym refund', other_party: 'Acme Gym', other_party_email: 'billing@acme.example', category: 'subscriptions', what_is_owed: 'a refund', amount: 90, currency: 'GBP', dates: [] };

// Makes a case and confirms its details, which writes the first draft.
async function readyCase(ctx, auth, { email = 'billing@acme.example', name = 'Test Owner' } = {}) {
  const res = await postMultipart(ctx.app, '/cases', { csrf: auth.csrf, sentence: 'I cancelled my gym in September but they still charge me.' }, [], auth.cookie);
  await ctx.app.idle();
  const id = Number(res.headers.get('location').split('/').pop());
  const fields = { csrf: auth.csrf, title: 'Gym refund', other_party: 'Acme Gym', other_party_email: email, category: 'subscriptions', what_is_owed: 'a refund' };
  if (name) fields.your_name = name;
  const conf = await post(ctx.app, `/cases/${id}/details`, fields, auth.cookie);
  await ctx.app.idle();
  const draft = ctx.db.prepare('SELECT * FROM drafts WHERE case_id = ?').get(id);
  return { id, conf, draft };
}

test('confirming the details writes the first email, signed with the user\'s name; nothing is sent', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { id, draft } = await readyCase(ctx, auth);
  assert.equal(draft.status, 'pending');
  assert.equal(draft.kind, 'first');
  assert.match(draft.body, /Test Owner/);
  assert.equal(ctx.sends.length, 0);
  const args = ctx.writerCalls.find((c) => c.draft).draft;
  assert.equal(args.userName, 'Test Owner');
  assert.match(args.replyBy, /\d{1,2} \w+ \d{4}/);
  const html = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(html, /Approve and send/);
  assert.equal(ctx.db.prepare('SELECT status FROM cases WHERE id = ?').pluck().get(id), 'needs_you');
});

test('without a name, the details are not confirmed and no email is written', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { conf, draft } = await readyCase(ctx, auth, { name: '' });
  assert.equal(conf.status, 422);
  assert.match(await conf.text(), /Add your name/);
  assert.equal(draft, undefined);
});

test('approving sends once, with an Idempotency-Key, and the case waits on them', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { id, draft } = await readyCase(ctx, auth);
  const res = await post(ctx.app, `/drafts/${draft.id}/approve`, { csrf: auth.csrf }, auth.cookie);
  assert.equal(res.status, 303);
  assert.equal(ctx.sends.length, 1);
  assert.equal(ctx.sends[0].to, 'billing@acme.example');
  assert.equal(ctx.sends[0].idempotencyKey, draft.idempotency_key);
  const after = ctx.db.prepare('SELECT * FROM drafts WHERE id = ?').get(draft.id);
  assert.equal(after.status, 'sent');
  const kase = ctx.db.prepare('SELECT * FROM cases WHERE id = ?').get(id);
  assert.equal(kase.status, 'waiting');
  assert.equal(kase.agentmail_thread_id, 't1');
  assert.equal(ctx.db.prepare("SELECT COUNT(*) FROM messages WHERE case_id = ? AND direction = 'out'").pluck().get(id), 1);
});

test('approving twice, even at the same moment, sends only once', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { draft } = await readyCase(ctx, auth);
  await Promise.all([1, 2, 3].map(() => post(ctx.app, `/drafts/${draft.id}/approve`, { csrf: auth.csrf }, auth.cookie)));
  await post(ctx.app, `/drafts/${draft.id}/approve`, { csrf: auth.csrf }, auth.cookie);
  await post(ctx.app, `/drafts/${draft.id}/retry`, { csrf: auth.csrf }, auth.cookie);
  assert.equal(ctx.sends.length, 1);
});

test('nothing is sent without approval, or without the CSRF token', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { draft } = await readyCase(ctx, auth);
  await post(ctx.app, `/drafts/${draft.id}/edit`, { csrf: auth.csrf, subject: 'New subject', body: 'New body text here.' }, auth.cookie);
  const noToken = await post(ctx.app, `/drafts/${draft.id}/approve`, {}, auth.cookie);
  assert.equal(noToken.status, 403);
  await ctx.app.request('/hooks/tick', { method: 'POST' });
  await ctx.jobs.idle();
  assert.equal(ctx.sends.length, 0);
  assert.equal(ctx.db.prepare('SELECT subject FROM drafts WHERE id = ?').pluck().get(draft.id), 'New subject');
});

test('without their email address the draft cannot be sent', async () => {
  const ctx = makeApp({ extracted: { ...EXTRACTED, other_party_email: '' } });
  const auth = await signedIn(ctx);
  const { id, draft } = await readyCase(ctx, auth, { email: '' });
  const html = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(html, /Add their email address/);
  await post(ctx.app, `/drafts/${draft.id}/approve`, { csrf: auth.csrf }, auth.cookie);
  assert.equal(ctx.sends.length, 0);
  assert.equal(ctx.db.prepare('SELECT status FROM drafts WHERE id = ?').pluck().get(draft.id), 'pending');
});

test('a refused send goes back for checking with a new key; nothing went out', async () => {
  const ctx = makeApp({ extracted: EXTRACTED, sendResult: (m, n) => (n === 1 ? Object.assign(new Error('bad'), { status: 422 }) : null) });
  const auth = await signedIn(ctx);
  const { draft } = await readyCase(ctx, auth);
  await post(ctx.app, `/drafts/${draft.id}/approve`, { csrf: auth.csrf }, auth.cookie);
  const after = ctx.db.prepare('SELECT * FROM drafts WHERE id = ?').get(draft.id);
  assert.equal(after.status, 'pending');
  assert.notEqual(after.idempotency_key, draft.idempotency_key);
  assert.match(after.error, /nothing was sent/);
});

test('an unclear send is finished later with the same key and cannot be edited meanwhile', async () => {
  const ctx = makeApp({ extracted: EXTRACTED, sendResult: (m, n) => (n === 1 ? Object.assign(new Error('timeout'), { status: 504 }) : null) });
  const auth = await signedIn(ctx);
  const { draft } = await readyCase(ctx, auth);
  await post(ctx.app, `/drafts/${draft.id}/approve`, { csrf: auth.csrf }, auth.cookie);
  let d = ctx.db.prepare('SELECT * FROM drafts WHERE id = ?').get(draft.id);
  assert.equal(d.status, 'approved');
  await post(ctx.app, `/drafts/${draft.id}/edit`, { csrf: auth.csrf, subject: 'changed', body: 'changed body' }, auth.cookie);
  assert.equal(ctx.db.prepare('SELECT subject FROM drafts WHERE id = ?').pluck().get(draft.id), draft.subject);
  await post(ctx.app, `/drafts/${draft.id}/retry`, { csrf: auth.csrf }, auth.cookie);
  d = ctx.db.prepare('SELECT * FROM drafts WHERE id = ?').get(draft.id);
  assert.equal(d.status, 'sent');
  assert.equal(ctx.sends.length, 2);
  assert.equal(ctx.sends[0].idempotencyKey, ctx.sends[1].idempotencyKey);
});

test('a dropped draft is never sent', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { draft } = await readyCase(ctx, auth);
  await post(ctx.app, `/drafts/${draft.id}/reject`, { csrf: auth.csrf }, auth.cookie);
  await post(ctx.app, `/drafts/${draft.id}/approve`, { csrf: auth.csrf }, auth.cookie);
  assert.equal(ctx.sends.length, 0);
});

test('nobody can act on another person\'s draft', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  ctx.db.prepare("INSERT INTO users (email, created_at) VALUES ('other@example.test','n')").run();
  const cid = ctx.db.prepare("INSERT INTO cases (user_id, title, other_party_email, created_at, updated_at) VALUES (2, 'x', 'victim@example.test', 'n', 'n')").run().lastInsertRowid;
  const did = ctx.db.prepare("INSERT INTO drafts (case_id, kind, subject, body, idempotency_key, created_at) VALUES (?, 'first', 's', 'body text', 'k1', 'n')").run(cid).lastInsertRowid;
  for (const a of ['approve', 'edit', 'reject', 'retry']) {
    const res = await post(ctx.app, `/drafts/${did}/${a}`, { csrf: auth.csrf, subject: 'x', body: 'y y y' }, auth.cookie);
    assert.equal(res.status, 404, a);
  }
  assert.equal(ctx.sends.length, 0);
  assert.equal(ctx.db.prepare('SELECT status FROM drafts WHERE id = ?').pluck().get(did), 'pending');
});

test('when the writer is down, no draft is made and the user can ask again', async () => {
  const ctx = makeApp({ extracted: EXTRACTED, draftFails: true });
  const auth = await signedIn(ctx);
  const { id, conf, draft } = await readyCase(ctx, auth);
  assert.equal(conf.status, 303);
  assert.equal(draft, undefined);
  const html = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(html, /couldn(&#39;|')t be written just now/);
  assert.match(html, /Write the email/);
  assert.equal(ctx.sends.length, 0);
});

test('confirming answers at once; the page shows the email being written, then the email', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  let release;
  const slow = new Promise((r) => (release = r));
  const original = ctx.writer.draftEmail;
  ctx.writer.draftEmail = async (a) => { await slow; return original(a); };
  const res = await postMultipart(ctx.app, '/cases', { csrf: auth.csrf, sentence: 'I cancelled my gym in September but they still charge me.' }, [], auth.cookie);
  await ctx.app.idle();
  const id = Number(res.headers.get('location').split('/').pop());
  const conf = await post(ctx.app, `/cases/${id}/details`, { csrf: auth.csrf, your_name: 'Test Owner', title: 'Gym refund', category: 'subscriptions', other_party_email: 'billing@acme.example' }, auth.cookie);
  assert.equal(conf.status, 303);
  const during = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(during, /Writing the email/);
  assert.match(during, /http-equiv="refresh"/);
  release();
  await ctx.app.idle();
  const after = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(after, /Approve and send/);
});
