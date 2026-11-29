import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { makeApp, signedIn, post, postMultipart } from './helpers.js';

const EXTRACTED = { title: 'Gym refund', other_party: 'Acme Gym', other_party_email: 'billing@acme.example', category: 'subscriptions', what_is_owed: 'a refund', amount: 90, currency: 'GBP', dates: [] };

async function confirmedCase(ctx, auth) {
  const res = await postMultipart(ctx.app, '/cases', { csrf: auth.csrf, sentence: 'I cancelled my gym in September but they still charge me.' },
    [new File(['receipt'], 'receipt.txt', { type: 'text/plain' })], auth.cookie);
  await ctx.app.idle();
  const id = Number(res.headers.get('location').split('/').pop());
  await post(ctx.app, `/cases/${id}/details`, { csrf: auth.csrf, your_name: 'T', title: 'Gym refund', other_party: 'Acme Gym', other_party_email: 'billing@acme.example', category: 'subscriptions', amount: '90', currency: 'GBP' }, auth.cookie);
  await ctx.app.idle();
  return id;
}

test('closing records the outcome and what came back, drops pending emails, and shows in Done', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const id = await confirmedCase(ctx, auth);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) FROM drafts WHERE case_id = ? AND status = 'pending'").pluck().get(id), 1);
  const res = await post(ctx.app, `/cases/${id}/close`, { csrf: auth.csrf, result: 'got', amount_received: '90', currency_received: 'gbp', note: 'Refunded in full.' }, auth.cookie);
  assert.equal(res.status, 303);
  const c = ctx.db.prepare('SELECT * FROM cases WHERE id = ?').get(id);
  assert.equal(c.status, 'closed');
  assert.equal(c.amount_received, 90);
  assert.match(c.outcome, /You got what you were waiting for\. Refunded in full\./);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) FROM drafts WHERE case_id = ? AND status = 'pending'").pluck().get(id), 0);
  const done = await (await ctx.app.request('/?tab=closed', { headers: { cookie: auth.cookie } })).text();
  assert.match(done, /£90\.00/);
  const page = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(page, /Outcome/);
  assert.match(page, /Reopen/);
});

test('closing is checked in code', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const id = await confirmedCase(ctx, auth);
  for (const [fields, msg] of [[{ result: 'maybe' }, /Choose how it ended/], [{ result: 'got', amount_received: 'lots' }, /should be a number/], [{ result: 'got', amount_received: '5', currency_received: '' }, /Add the currency/]]) {
    const r = await post(ctx.app, `/cases/${id}/close`, { csrf: auth.csrf, ...fields }, auth.cookie);
    assert.match(await r.text(), msg);
  }
  assert.equal(ctx.db.prepare('SELECT status FROM cases WHERE id = ?').pluck().get(id), 'needs_you');
});

test('a closed case can be reopened', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const id = await confirmedCase(ctx, auth);
  await post(ctx.app, `/cases/${id}/close`, { csrf: auth.csrf, result: 'none' }, auth.cookie);
  await post(ctx.app, `/cases/${id}/reopen`, { csrf: auth.csrf }, auth.cookie);
  assert.equal(ctx.db.prepare('SELECT status FROM cases WHERE id = ?').pluck().get(id), 'needs_you');
});

test('deleting removes the case, its rows and its proof files; it needs the confirmation', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const id = await confirmedCase(ctx, auth);
  const file = ctx.db.prepare('SELECT local_path FROM evidence WHERE case_id = ?').pluck().get(id);
  assert.ok(existsSync(file));
  await post(ctx.app, `/cases/${id}/delete`, { csrf: auth.csrf }, auth.cookie); // no confirmation: nothing happens
  assert.equal(ctx.db.prepare('SELECT COUNT(*) FROM cases').pluck().get(), 1);
  const res = await post(ctx.app, `/cases/${id}/delete`, { csrf: auth.csrf, confirm: 'yes' }, auth.cookie);
  assert.equal(res.status, 303);
  for (const t of ['cases', 'drafts', 'evidence', 'events', 'deadlines', 'messages']) assert.equal(ctx.db.prepare(`SELECT COUNT(*) FROM ${t}`).pluck().get(), 0, t);
  assert.ok(!existsSync(file));
});
