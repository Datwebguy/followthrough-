import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, signedIn, post, postMultipart, OWNER } from './helpers.js';

const DAY = 86400_000;
const EXTRACTED = { title: 'Gym refund', other_party: 'Acme Gym', other_party_email: 'billing@acme.example', category: 'subscriptions', what_is_owed: 'a refund', dates: [] };

async function sentCase(ctx, extra = {}) {
  const auth = await signedIn(ctx);
  const res = await postMultipart(ctx.app, '/cases', { csrf: auth.csrf, sentence: 'I cancelled my gym in September but they still charge me.' }, [], auth.cookie);
  await ctx.app.idle();
  const id = Number(res.headers.get('location').split('/').pop());
  await post(ctx.app, `/cases/${id}/details`, { csrf: auth.csrf, your_name: 'Test Owner', title: 'Gym refund', other_party: 'Acme Gym', other_party_email: 'billing@acme.example', category: 'subscriptions', ...extra }, auth.cookie);
  await ctx.app.idle();
  const draft = ctx.db.prepare('SELECT * FROM drafts WHERE case_id = ?').get(id);
  await post(ctx.app, `/drafts/${draft.id}/approve`, { csrf: auth.csrf }, auth.cookie);
  return { auth, id };
}
async function tick(ctx) { await ctx.app.request('/hooks/tick', { method: 'POST' }); await ctx.jobs.idle(); }

test('after the follow-up days pass with no reply, one follow-up is prepared and the user is told once', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const { id } = await sentCase(ctx);
  ctx.clock.t += 6 * DAY;
  await tick(ctx);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) FROM drafts WHERE kind = 'follow_up'").pluck().get(), 0); // not yet
  ctx.clock.t += 1 * DAY + 1000;
  await tick(ctx);
  ctx.clock.t += 60_000 * 5; await tick(ctx); // a second check changes nothing
  const fu = ctx.db.prepare("SELECT * FROM drafts WHERE kind = 'follow_up'").all();
  assert.equal(fu.length, 1);
  assert.equal(fu[0].status, 'pending');
  assert.equal(ctx.db.prepare('SELECT status FROM cases WHERE id = ?').pluck().get(id), 'needs_you');
  const told = ctx.notices.filter((n) => /No reply yet/.test(n.subject));
  assert.equal(told.length, 1);
  assert.equal(told[0].to, OWNER);
  assert.match(told[0].text, /https:\/\/app\.example\.test\/cases\/\d+/);
  assert.equal(ctx.sends.length, 1); // only the first email ever went to them
});

test('no follow-up when they replied, and the interval can be shortened per case', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const { id } = await sentCase(ctx, { follow_up_days: '2' });
  assert.equal(ctx.db.prepare('SELECT follow_up_days FROM cases WHERE id = ?').pluck().get(id), 2);
  ctx.inbox.unshift({ message_id: '<r@acme>', thread_id: 't1', labels: ['received'], from: 'billing@acme.example', subject: 'Re', timestamp: new Date(ctx.clock.t + DAY).toISOString(), full: { extracted_text: 'Looking into it.' } });
  ctx.clock.t += 3 * DAY;
  await tick(ctx);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) FROM drafts WHERE kind = 'follow_up'").pluck().get(), 0);
});

test('a bad follow-up interval is refused', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  const auth = await signedIn(ctx);
  const res = await postMultipart(ctx.app, '/cases', { csrf: auth.csrf, sentence: 'I cancelled my gym in September but they still charge me.' }, [], auth.cookie);
  await ctx.app.idle();
  const id = Number(res.headers.get('location').split('/').pop());
  const bad = await post(ctx.app, `/cases/${id}/details`, { csrf: auth.csrf, your_name: 'T', title: 'x', category: 'refunds', follow_up_days: '0' }, auth.cookie);
  assert.equal(bad.status, 422);
  assert.match(await bad.text(), /Follow up after 1 to 60 days/);
});

test('a confirmed date inside 5 days is warned about once; unconfirmed and far dates are not', async () => {
  const ctx = makeApp({ extracted: { ...EXTRACTED, dates: [{ label: 'Suggested only', date: '2026-12-03' }] } });
  const auth = await signedIn(ctx);
  const res = await postMultipart(ctx.app, '/cases', { csrf: auth.csrf, sentence: 'I cancelled my gym in September but they still charge me.' }, [], auth.cookie);
  await ctx.app.idle();
  const id = Number(res.headers.get('location').split('/').pop());
  // The clock is 1 Dec 2026. Confirm one date 4 days away and one 30 days away; the suggested one is removed.
  await post(ctx.app, `/cases/${id}/details`, { csrf: auth.csrf, your_name: 'T', title: 'Gym refund', category: 'subscriptions',
    deadline_label_0: 'Bank dispute window closes', deadline_date_0: '2026-12-05', deadline_label_1: 'Far away', deadline_date_1: '2026-12-31' }, auth.cookie);
  await ctx.app.idle();
  await tick(ctx); await tick(ctx);
  const warned = ctx.db.prepare('SELECT label FROM deadlines WHERE warned_at IS NOT NULL').pluck().all();
  assert.deepEqual(warned, ['Bank dispute window closes']);
  const n = ctx.notices.filter((x) => /Bank dispute window closes/.test(x.subject));
  assert.equal(n.length, 1);
  assert.match(n[0].subject, /in 4 days/);
  const html = await (await ctx.app.request(`/cases/${id}`, { headers: { cookie: auth.cookie } })).text();
  assert.match(html, /Bank dispute window closes: in 4 days/);
});

test('a notice that fails to send is tried again on the next check, and is sent exactly once', async () => {
  const ctx = makeApp({ extracted: EXTRACTED });
  await sentCase(ctx);
  let fails = 2; // the first send and the retry at the end of the same check both fail
  const realPush = ctx.notices.push.bind(ctx.notices);
  ctx.notices.push = (m) => { if (fails > 0) { fails--; throw new Error('mail down'); } return realPush(m); };
  ctx.clock.t += 8 * DAY;
  await tick(ctx);
  assert.equal(ctx.notices.length, 0);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) FROM notices WHERE sent_at IS NULL').pluck().get(), 1);
  ctx.clock.t += 30 * 60_000;
  await tick(ctx);
  await tick(ctx);
  assert.equal(ctx.notices.filter((n) => /No reply yet/.test(n.subject)).length, 1);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) FROM notices WHERE sent_at IS NULL').pluck().get(), 0);
});
