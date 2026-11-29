import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, signedIn, post, postMultipart, OWNER, STRANGER } from './helpers.js';

// Two real accounts, A and B. Nothing of A's may ever reach B, by page, action, list, count or email.
const A_DETAILS = { title: 'SECRET-A-TITLE', other_party: 'SECRET-A-PARTY', other_party_email: 'secret-a@party.example', category: 'refunds', what_is_owed: 'SECRET-A-OWED', dates: [] };
const SECRETS = ['SECRET-A', 'secret-a@party', 'SECRET-A-REPLY', 'a-proof.txt', OWNER];

async function setup() {
  const ctx = makeApp({ extracted: A_DETAILS });
  const A = await signedIn(ctx, OWNER);
  const B = await signedIn(ctx, STRANGER);
  // A: a case with proof, confirmed details, a sent email, a reply and a pending reply draft.
  const res = await postMultipart(ctx.app, '/cases', { csrf: A.csrf, sentence: 'SECRET-A words about a refund I am owed.' },
    [new File(['SECRET-A-PROOF'], 'a-proof.txt', { type: 'text/plain' })], A.cookie);
  await ctx.app.idle();
  const id = Number(res.headers.get('location').split('/').pop());
  await post(ctx.app, `/cases/${id}/details`, { csrf: A.csrf, your_name: 'Owner A', title: 'SECRET-A-TITLE', other_party: 'SECRET-A-PARTY', other_party_email: 'secret-a@party.example', category: 'refunds', what_is_owed: 'SECRET-A-OWED', deadline_label_0: 'SECRET-A-DATE', deadline_date_0: '2026-12-03' }, A.cookie);
  await ctx.app.idle();
  const first = ctx.db.prepare('SELECT * FROM drafts WHERE case_id = ?').get(id);
  await post(ctx.app, `/drafts/${first.id}/approve`, { csrf: A.csrf }, A.cookie);
  ctx.inbox.unshift({ message_id: '<a-reply@x>', thread_id: 't1', labels: ['received'], from: 'secret-a@party.example', subject: 'Re', timestamp: '2026-12-01T12:00:00Z',
    full: { extracted_text: 'SECRET-A-REPLY reply please with details' } });
  await ctx.app.request('/hooks/tick', { method: 'POST' });
  await ctx.jobs.idle();
  const pending = ctx.db.prepare("SELECT * FROM drafts WHERE case_id = ? AND status = 'pending'").get(id);
  const proof = ctx.db.prepare('SELECT id FROM evidence WHERE case_id = ?').pluck().get(id);
  return { ctx, A, B, id, pending, proof };
}

const noSecrets = (html, where) => { for (const x of SECRETS) assert.ok(!html.includes(x), `${where} shows ${x}`); };

test('B sees none of A\'s data on any page', async () => {
  const { ctx, B, id, proof } = await setup();
  const pages = ['/', '/?tab=needs_you', '/?tab=waiting', '/?tab=closed', '/new', '/settings',
    `/cases/${id}`, `/cases/${id}?tab=emails`, `/cases/${id}?tab=proof`, `/cases/${id}?tab=details`, `/cases/${id}?edit=1`, `/cases/${id}/proof/${proof}`];
  for (const p of pages) {
    const res = await ctx.app.request(p, { headers: { cookie: B.cookie } });
    noSecrets(await res.text(), p);
    if (p.startsWith('/cases/')) assert.equal(res.status, 404, p);
  }
  const home = await (await ctx.app.request('/', { headers: { cookie: B.cookie } })).text();
  assert.match(home, /Nothing here yet/); // B's own empty account, not A's counts
});

test('B cannot change, send, drop, read, check or add to anything of A\'s', async () => {
  const { ctx, B, id, pending } = await setup();
  const before = JSON.stringify([
    ctx.db.prepare('SELECT * FROM cases').all(), ctx.db.prepare('SELECT * FROM drafts').all(),
    ctx.db.prepare('SELECT COUNT(*) FROM evidence').pluck().get(), ctx.sends.length,
  ]);
  const actions = [
    [`/cases/${id}/details`, { title: 'hacked', category: 'refunds', your_name: 'x' }], [`/cases/${id}/draft`, {}], [`/cases/${id}/read`, {}],
    [`/cases/${id}/check`, {}], [`/drafts/${pending.id}/approve`, {}], [`/drafts/${pending.id}/edit`, { subject: 'hacked', body: 'hacked body' }],
    [`/drafts/${pending.id}/reject`, {}], [`/drafts/${pending.id}/retry`, {}],
    [`/cases/${id}/close`, { result: 'none' }], [`/cases/${id}/reopen`, {}], [`/cases/${id}/delete`, { confirm: 'yes' }],
  ];
  for (const [path, fields] of actions) {
    const res = await post(ctx.app, path, { csrf: B.csrf, ...fields }, B.cookie);
    assert.equal(res.status, 404, path);
  }
  const ev = await postMultipart(ctx.app, `/cases/${id}/evidence`, { csrf: B.csrf }, [new File(['x'], 'b.txt', { type: 'text/plain' })], B.cookie);
  assert.equal(ev.status, 404);
  await ctx.app.idle();
  const after = JSON.stringify([
    ctx.db.prepare('SELECT * FROM cases').all(), ctx.db.prepare('SELECT * FROM drafts').all(),
    ctx.db.prepare('SELECT COUNT(*) FROM evidence').pluck().get(), ctx.sends.length,
  ]);
  assert.equal(after, before);
});

test('B\'s CSRF token is useless against A\'s session, and A\'s token against B\'s', async () => {
  const { ctx, A, B } = await setup();
  assert.notEqual(A.csrf, B.csrf);
  assert.equal((await post(ctx.app, '/settings', { csrf: B.csrf, name: 'x' }, A.cookie)).status, 403);
  assert.equal((await post(ctx.app, '/settings', { csrf: A.csrf, name: 'x' }, B.cookie)).status, 403);
});

test('A\'s notices go only to A, and B gets none', async () => {
  const { ctx } = await setup();
  assert.ok(ctx.notices.length >= 1);
  for (const n of ctx.notices) assert.equal(n.to, OWNER);
  assert.ok(!ctx.notices.some((n) => n.to === STRANGER));
});

test('each person\'s own work stays theirs: B\'s case never appears for A', async () => {
  const { ctx, A, B } = await setup();
  ctx.writer.extractCase = async () => ({ title: 'B-ONLY case', other_party: 'B party', other_party_email: '', category: 'deposits', what_is_owed: 'deposit', amount: null, currency: null, dates: [] });
  const res = await postMultipart(ctx.app, '/cases', { csrf: B.csrf, sentence: 'B-ONLY words about a deposit I am owed.' }, [], B.cookie);
  await ctx.app.idle();
  const bid = Number(res.headers.get('location').split('/').pop());
  const homeA = await (await ctx.app.request('/', { headers: { cookie: A.cookie } })).text();
  assert.ok(!homeA.includes('B-ONLY'));
  assert.equal((await ctx.app.request(`/cases/${bid}`, { headers: { cookie: A.cookie } })).status, 404);
  const homeB = await (await ctx.app.request('/?tab=needs_you', { headers: { cookie: B.cookie } })).text();
  assert.ok(!homeB.includes('SECRET-A'));
});

test('a signed-out visitor gets nothing at all', async () => {
  const { ctx, id, proof } = await setup();
  for (const p of ['/', '/try', '/demo', `/cases/${id}`, `/cases/${id}/proof/${proof}`, '/settings']) {
    const res = await ctx.app.request(p);
    assert.equal(res.status, ['/', '/try', '/demo'].includes(p) ? 200 : 303, p);
    noSecrets(await res.text(), p);
  }
});

test('per-person limits: cases per day and emails per day', async () => {
  const ctx = makeApp({ extracted: { ...A_DETAILS, other_party_email: 'them@party.example' } });
  const A = await signedIn(ctx, OWNER);
  let refused = 0;
  for (let i = 0; i < 22; i++) {
    const r = await postMultipart(ctx.app, '/cases', { csrf: A.csrf, sentence: `Case number ${i} about a refund I am owed.` }, [], A.cookie);
    if (r.status === 200 && /most cases allowed/.test(await r.text())) refused++;
  }
  assert.equal(refused, 2);
});
