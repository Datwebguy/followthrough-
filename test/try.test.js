import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, post, cookieValue } from './helpers.js';

async function tryForm(app) {
  const res = await app.request('/try');
  const token = cookieValue(res, '__Host-ft-form');
  return { csrf: token, cookie: `__Host-ft-form=${token}`, html: await res.text() };
}

test('a visitor can try it with no account: it reads, writes the email, and explains a reply; nothing is sent', async () => {
  const ctx = makeApp({ extracted: { title: 'Subscription refund', other_party: 'Acme', other_party_email: 'billing@acme.example', category: 'subscriptions', what_is_owed: 'a refund', dates: [] } });
  const f = await tryForm(ctx.app);
  assert.match(f.html, /I cancelled my subscription three months ago/); // the approved example
  const res = await post(ctx.app, '/try', { csrf: f.csrf, who: 'Acme Gym', their_email: 'billing@acme.example', owed: 'refund', amount: '90 GBP', happened: 'I cancelled in September but they still charge me.', name: 'Sam' }, f.cookie);
  assert.equal(res.status, 303);
  const url = res.headers.get('location');
  await ctx.app.idle();
  let html = await (await ctx.app.request(url)).text();
  assert.match(html, /Subscription refund/);
  assert.match(html, /To Acme Gym · billing@acme\.example/);
  const told = ctx.writerCalls.find((w) => w.sentence);
  assert.equal(told.sentence, 'I am waiting on Acme Gym for a refund. The amount is 90 GBP. I cancelled in September but they still charge me.');
  assert.match(html, /The email it would send/);
  assert.match(html, /Sam/);
  const f2 = await tryForm(ctx.app);
  await post(ctx.app, `${url}/reply`, { csrf: f2.csrf, reply: 'We will refund you within 10 days.' }, f2.cookie);
  await ctx.app.idle();
  html = await (await ctx.app.request(url)).text();
  assert.match(html, /What they said/);
  assert.equal(ctx.sends.length, 0);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) FROM cases').pluck().get(), 0);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) FROM users').pluck().get(), 0);
});

test('try runs are private to their link, limited per visitor, and deleted after a day', async () => {
  const ctx = makeApp();
  assert.equal((await ctx.app.request('/try/not-a-real-token')).status, 303);
  let limited = false;
  for (let i = 0; i < 8; i++) {
    const f = await tryForm(ctx.app);
    const r = await post(ctx.app, '/try', { csrf: f.csrf, example: `Attempt ${i}: a shop owes me a refund.` }, f.cookie);
    if (r.status === 200 && /Lots of people are trying/.test(await r.text())) limited = true;
  }
  assert.ok(limited);
  await ctx.app.idle();
  ctx.clock.t += 25 * 3600_000;
  const f = await tryForm(ctx.app);
  await post(ctx.app, '/try', { csrf: f.csrf, example: 'A new day: a seller owes me a delivery.' }, f.cookie);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) FROM try_runs').pluck().get(), 1); // the old runs are gone
});

test('the try form needs its token', async () => {
  const ctx = makeApp();
  assert.equal((await post(ctx.app, '/try', { example: 'a shop owes me money back' })).status, 403);
  const f = await tryForm(ctx.app);
  const missing = await post(ctx.app, '/try', { csrf: f.csrf, who: '', happened: '' }, f.cookie);
  assert.match(await missing.text(), /Fill in who you are waiting on/);
});

test('the front page shows only totals, never anyone details', async () => {
  const ctx = makeApp();
  ctx.db.prepare("INSERT INTO users (email, created_at) VALUES ('x@example.test','n')").run();
  ctx.db.prepare("INSERT INTO cases (user_id,title,other_party,created_at,updated_at) VALUES (1,'PRIVATE-TITLE','PRIVATE-PARTY','n','n')").run();
  const html = await (await ctx.app.request('/')).text();
  assert.ok(!/PRIVATE|x@example\.test/.test(html));
  assert.match(html, /emails sent/);
});
