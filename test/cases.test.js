import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { makeApp, signedIn, post, postMultipart } from './helpers.js';

const EXTRACTED = {
  title: 'Gym refund', other_party: 'Acme Gym', other_party_email: 'billing@acme.example', category: 'subscriptions',
  what_is_owed: 'a refund of charges after cancelling', amount: 90, currency: 'GBP',
  dates: [{ label: 'Cancelled the membership', date: '2026-09-01' }],
};

async function newCase(ctx, auth, files = []) {
  const res = await postMultipart(ctx.app, '/cases', { csrf: auth.csrf, sentence: 'I cancelled my gym in September but they still charge me £30 a month.' }, files, auth.cookie);
  await ctx.app.idle();
  return { res, id: Number(res.headers.get('location')?.split('/').pop()) };
}

test('signed out, the new case page and case pages go to sign-in', async () => {
  const { app } = makeApp();
  for (const p of ['/new', '/cases/1', '/cases/1/proof/1']) assert.equal((await app.request(p)).status, 303, p);
});

test('a new case is made from the description, and its details wait for the user to confirm', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { res, id } = await newCase(ctx, auth);
  assert.equal(res.status, 303);
  assert.equal(ctx.writerCalls.length, 1);
  assert.match(ctx.writerCalls[0].today, /^\d{4}-\d{2}-\d{2}$/);
  const html = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(html, /Check the details/);
  assert.match(html, /Acme Gym/);
  assert.match(html, /billing@acme\.example/);
  assert.match(html, /2026-09-01/);
  const row = ctx.db.prepare('SELECT * FROM cases WHERE id = ?').get(id);
  assert.equal(row.status, 'needs_you');
  assert.equal(row.details_confirmed, 0);
  assert.equal(ctx.db.prepare('SELECT confirmed FROM deadlines WHERE case_id = ?').pluck().get(id), 0);
});

test('when the writer is down, the case keeps the words and offers to try again or fill in by hand', async () => {
  const ctx = makeApp({ writerFails: true });
  const auth = await signedIn(ctx);
  const { res, id } = await newCase(ctx, auth);
  assert.equal(res.status, 303);
  const html = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(html, /couldn(&#39;|')t read this just now/);
  assert.match(html, /Try again/);
  assert.match(html, /I cancelled my gym/);
  assert.match(html, /Check the details/);
});

test('while the writer reads, the page says so, refreshes itself and holds the form back', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  let release;
  const slow = new Promise((r) => (release = r));
  const original = ctx.writer.extractCase;
  ctx.writer.extractCase = async (...a) => { await slow; return original(...a); };
  const res = await postMultipart(ctx.app, '/cases', { csrf: auth.csrf, sentence: 'I cancelled my gym in September but they still charge me.' }, [], auth.cookie);
  assert.equal(res.status, 303); // answered at once, not after the writer
  const id = Number(res.headers.get('location').split('/').pop());
  const html = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(html, /Reading what you wrote/);
  assert.match(html, /http-equiv="refresh"/);
  assert.ok(!/Check the details/.test(html));
  release();
  await ctx.app.idle();
  const after = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(after, /Acme Gym/);
  assert.ok(!/http-equiv="refresh"/.test(after));
});

test('confirming the details is checked in code', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { id } = await newCase(ctx, auth);
  const bad = await post(ctx.app, `/cases/${id}/details`, { csrf: auth.csrf, title: 'Gym refund', category: 'subscriptions', other_party_email: 'nope', amount: 'lots', currency: 'POUNDS', deadline_label_0: 'Cancelled', deadline_date_0: '2026-02-31' }, auth.cookie);
  assert.equal(bad.status, 422);
  const text = await bad.text();
  for (const m of [/email address doesn(&#39;|')t look right/, /amount should be a number/, /three letters/, /valid date/]) assert.match(text, m);
  assert.equal(ctx.db.prepare('SELECT details_confirmed FROM cases WHERE id = ?').pluck().get(id), 0);

  const ok = await post(ctx.app, `/cases/${id}/details`, {
    csrf: auth.csrf, your_name: 'Test Owner', title: 'Gym refund', other_party: 'Acme Gym', other_party_email: 'billing@acme.example', category: 'subscriptions',
    what_is_owed: 'refund', amount: '90', currency: 'gbp', deadline_label_0: 'Cancelled the membership', deadline_date_0: '2026-09-01',
    deadline_label_1: 'Bank dispute window closes', deadline_date_1: '2026-12-20',
  }, auth.cookie);
  assert.equal(ok.status, 303);
  const row = ctx.db.prepare('SELECT * FROM cases WHERE id = ?').get(id);
  assert.equal(row.details_confirmed, 1);
  assert.equal(row.currency, 'GBP');
  const dl = ctx.db.prepare('SELECT label, due_at, confirmed, source FROM deadlines WHERE case_id = ? ORDER BY due_at').all(id);
  assert.deepEqual(dl.map((d) => [d.label, d.due_at, d.confirmed, d.source]), [
    ['Cancelled the membership', '2026-09-01', 1, 'from your description'],
    ['Bank dispute window closes', '2026-12-20', 1, 'you'],
  ]);
  const page = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(page, /You confirmed the details/);
  assert.match(page, /20 Dec 2026/);
});

test('proof is saved with the case, can be opened by its owner, and odd files are refused', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const good = new File(['receipt text'], 'receipt.txt', { type: 'text/plain' });
  const odd = new File(['MZ'], 'run.exe', { type: 'application/x-msdownload' });
  const { id } = await newCase(ctx, auth, [good, odd]);
  const ev = ctx.db.prepare('SELECT * FROM evidence WHERE case_id = ?').all(id);
  assert.equal(ev.length, 1);
  assert.ok(existsSync(ev[0].local_path));
  assert.ok(ev[0].local_path.startsWith(ctx.uploadsDir));
  const res = await ctx.app.request(`/cases/${id}/proof/${ev[0].id}`, { headers: { cookie: auth.cookie } });
  assert.equal(await res.text(), 'receipt text');
  assert.match(res.headers.get('content-security-policy'), /sandbox/);
  const page = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(page, /receipt\.txt/);
  assert.match(page, /Not added: run\.exe/);
});

test('one person can never open another person\'s case or proof', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  ctx.db.prepare("INSERT INTO users (email, created_at) VALUES ('other@example.test','n')").run();
  const otherId = ctx.db.prepare("INSERT INTO cases (user_id, title, created_at, updated_at) VALUES (2, 'NOT-YOURS', 'n', 'n')").run().lastInsertRowid;
  ctx.db.prepare("INSERT INTO evidence (case_id, box_file_id, name, local_path, added_at) VALUES (?, '', 'x.txt', '/etc/hostname', 'n')").run(otherId);
  const page = await ctx.app.request(`/cases/${otherId}`, { headers: { cookie: auth.cookie } });
  assert.equal(page.status, 404);
  assert.ok(!(await page.text()).includes('NOT-YOURS'));
  assert.equal((await ctx.app.request(`/cases/${otherId}/proof/1`, { headers: { cookie: auth.cookie } })).status, 404);
  const home = await (await ctx.app.request('/', { headers: { cookie: auth.cookie } })).text();
  assert.ok(!home.includes('NOT-YOURS'));
  const edit = await post(ctx.app, `/cases/${otherId}/details`, { csrf: auth.csrf, title: 'hacked', category: 'refunds' }, auth.cookie);
  assert.equal(edit.status, 404);
  assert.equal(ctx.db.prepare('SELECT title FROM cases WHERE id = ?').pluck().get(otherId), 'NOT-YOURS');
});

test('creating a case needs the CSRF token', async () => {
  const ctx = makeApp();
  const auth = await signedIn(ctx);
  const res = await postMultipart(ctx.app, '/cases', { sentence: 'I am owed a refund by a shop.' }, [], auth.cookie);
  assert.equal(res.status, 403);
  assert.equal(ctx.writerCalls.length, 0);
});

test('the home page groups cases and shows what came back', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { id } = await newCase(ctx, auth);
  ctx.db.prepare("UPDATE cases SET status = 'closed', amount_received = 90, currency = 'GBP' WHERE id = ?").run(id);
  const html = await (await ctx.app.request('/', { headers: { cookie: auth.cookie } })).text();
  for (const h of ['Needs you', 'Waiting', 'Resolved', 'Done']) assert.match(html, new RegExp(h));
  const done = await (await ctx.app.request('/?tab=closed', { headers: { cookie: auth.cookie } })).text();
  assert.match(done, /What you(&#39;|')ve got back/);
  assert.match(done, /£90\.00/);
  assert.match(done, /Gym refund/);
});

test('the You page saves the name used to sign emails', async () => {
  const ctx = makeApp();
  const auth = await signedIn(ctx);
  const page1 = await (await ctx.app.request('/settings', { headers: { cookie: auth.cookie } })).text();
  assert.match(page1, /owner@example\.test/);
  const res = await post(ctx.app, '/settings', { csrf: auth.csrf, name: '  Test   Owner ' }, auth.cookie);
  assert.equal(res.status, 303);
  assert.equal(ctx.db.prepare('SELECT name FROM users WHERE id = 1').pluck().get(), 'Test Owner');
  assert.equal((await post(ctx.app, '/settings', { name: 'x' }, auth.cookie)).status, 403);
});

test('each case tab opens and shows its part', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const { id } = await newCase(ctx, auth, [new File(['r'], 'receipt.txt', { type: 'text/plain' })]);
  const get = async (q) => (await ctx.app.request(`/cases/${id}${q}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(await get('?tab=proof'), /receipt\.txt/);
  assert.match(await get('?tab=emails'), /No emails yet/);
  assert.match(await get('?tab=details'), /Check the details/);
  assert.match(await get('?tab=nonsense'), /Check the details/); // unknown tab falls back to Now
});

test('unknown addresses show a page that leads back, not a bare error', async () => {
  const ctx = makeApp();
  const auth = await signedIn(ctx);
  const res = await ctx.app.request('/no/such/page', { headers: { cookie: auth.cookie } });
  assert.equal(res.status, 404);
  assert.match(await res.text(), /Go to your cases/);
  const cases = await ctx.app.request('/cases', { headers: { cookie: auth.cookie } });
  assert.equal(cases.status, 303);
  assert.equal(cases.headers.get('location'), '/');
});
