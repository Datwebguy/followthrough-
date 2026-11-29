import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, openForm, post, requestCode, signIn, tick, cookieValue, OWNER, STRANGER } from './helpers.js';

const norm = (html) => html.replace(/value="[^"]*"/g, 'value=""');

test('a signed-out visit shows the front page; private pages go to sign-in', async () => {
  const { app } = makeApp();
  const res = await app.request('/');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Try it now/);
  assert.match(html, /href="\/signin"/);
  for (const p of ['/new', '/settings', '/cases/1', '/?tab=waiting']) {
    const r = await app.request(p);
    if (p === '/?tab=waiting') { assert.equal(r.status, 200); continue; } // still the front page
    assert.equal(r.status, 303, p);
    assert.equal(r.headers.get('location'), '/signin');
  }
});

test('signed-out actions are refused, not redirected', async () => {
  const { app } = makeApp();
  for (const path of ['/signout', '/cases', '/drafts/1/approve']) {
    const res = await post(app, path, {});
    assert.equal(res.status, 401, path);
  }
});

test('the owner gets one email with a code and a link', async () => {
  const ctx = makeApp();
  const { mail } = await requestCode(ctx);
  assert.equal(ctx.mails.length, 1);
  assert.equal(mail.to, OWNER);
  assert.match(mail.text, /\b\d{6}\b/);
  assert.match(mail.text, /https:\/\/app\.example\.test\/signin\/[\w-]{20,}/);
  assert.ok(mail.idempotencyKey);
});

test('anyone can sign up with their own email, and the page is the same for new and known addresses', async () => {
  const ctx = makeApp();
  const known = await requestCode(ctx, OWNER);
  const fresh = await requestCode(ctx, STRANGER);
  assert.equal(ctx.mails.length, 2);
  assert.equal(ctx.mails[1].to, STRANGER);
  const a = norm(await known.res.text()).replace(OWNER, '');
  const b = norm(await fresh.res.text()).replace(STRANGER, '');
  assert.equal(a, b);
});

test('a code only signs in the address it was sent to', async () => {
  const ctx = makeApp();
  const { form, mail } = await requestCode(ctx, OWNER);
  const code = mail.text.match(/\b(\d{6})\b/)[1];
  const res = await post(ctx.app, '/signin/code', { email: STRANGER, code, csrf: form.csrf }, form.cookie);
  assert.equal(cookieValue(res, '__Host-ft'), null);
});

test('a code works once', async () => {
  const ctx = makeApp();
  const { form, mail } = await requestCode(ctx);
  const code = mail.text.match(/\b(\d{6})\b/)[1];
  const first = await post(ctx.app, '/signin/code', { email: OWNER, code, csrf: form.csrf }, form.cookie);
  assert.equal(first.status, 303);
  assert.ok(cookieValue(first, '__Host-ft'));
  const again = await post(ctx.app, '/signin/code', { email: OWNER, code, csrf: form.csrf }, form.cookie);
  assert.equal(again.status, 200);
  assert.equal(cookieValue(again, '__Host-ft'), null);
});

test('a code expires after 15 minutes', async () => {
  const ctx = makeApp();
  const { form, mail } = await requestCode(ctx);
  const code = mail.text.match(/\b(\d{6})\b/)[1];
  ctx.clock.t += 15 * 60_000 + 1000;
  const res = await post(ctx.app, '/signin/code', { email: OWNER, code, csrf: form.csrf }, form.cookie);
  assert.equal(cookieValue(res, '__Host-ft'), null);
});

test('a link works once and expires', async () => {
  const ctx = makeApp();
  const { mail } = await requestCode(ctx);
  const path = new URL(mail.text.match(/https:\/\/\S+/)[0]).pathname;
  const first = await ctx.app.request(path);
  assert.equal(first.status, 303);
  assert.ok(cookieValue(first, '__Host-ft'));
  const second = await ctx.app.request(path);
  assert.equal(cookieValue(second, '__Host-ft'), null);

  const late = makeApp();
  const m2 = (await requestCode(late)).mail;
  late.clock.t += 16 * 60_000;
  const res = await late.app.request(new URL(m2.text.match(/https:\/\/\S+/)[0]).pathname);
  assert.equal(cookieValue(res, '__Host-ft'), null);
});

test('five wrong codes void the sign-in, even if the right code follows', async () => {
  const ctx = makeApp();
  const { form, mail } = await requestCode(ctx);
  const code = mail.text.match(/\b(\d{6})\b/)[1];
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await post(ctx.app, '/signin/code', { email: OWNER, code: wrong, csrf: form.csrf }, form.cookie);
  const res = await post(ctx.app, '/signin/code', { email: OWNER, code, csrf: form.csrf }, form.cookie);
  assert.equal(cookieValue(res, '__Host-ft'), null);
});

test('at most three sign-in emails an hour', async () => {
  const ctx = makeApp();
  for (let i = 0; i < 5; i++) await requestCode(ctx);
  assert.equal(ctx.mails.length, 3);
  ctx.clock.t += 61 * 60_000;
  await requestCode(ctx);
  assert.equal(ctx.mails.length, 4);
});

test('codes, links and sessions are stored only as hashes', async () => {
  const ctx = makeApp();
  const { form, mail } = await requestCode(ctx);
  const code = mail.text.match(/\b(\d{6})\b/)[1];
  const token = mail.text.match(/signin\/([\w-]+)/)[1];
  const res = await post(ctx.app, '/signin/code', { email: OWNER, code, csrf: form.csrf }, form.cookie);
  const session = cookieValue(res, '__Host-ft');
  const dump = JSON.stringify([
    ctx.db.prepare('SELECT * FROM sign_in_links').all(),
    ctx.db.prepare('SELECT * FROM sessions').all(),
  ]);
  assert.ok(!dump.includes(token));
  assert.ok(!dump.includes(session));
  assert.ok(!dump.includes(`"${code}"`));
});

test('the session cookie is HttpOnly, Secure and SameSite=Lax', async () => {
  const ctx = makeApp();
  const { res } = await signIn(ctx);
  const line = res.headers.getSetCookie().find((l) => l.startsWith('__Host-ft='));
  assert.match(line, /HttpOnly/i);
  assert.match(line, /Secure/i);
  assert.match(line, /SameSite=Lax/i);
  assert.match(line, /Path=\//i);
});

test('signed in, the home page opens; signed-in actions need the CSRF token', async () => {
  const ctx = makeApp();
  const { cookie } = await signIn(ctx);
  const home = await ctx.app.request('/', { headers: { cookie } });
  assert.equal(home.status, 200);
  const html = await home.text();
  const csrf = html.match(/name="csrf" value="([^"]+)"/)[1];

  const noToken = await post(ctx.app, '/signout', {}, cookie);
  assert.equal(noToken.status, 403);
  const wrong = await post(ctx.app, '/signout', { csrf: 'nope' }, cookie);
  assert.equal(wrong.status, 403);
  const crossSite = await ctx.app.request('/signout', { method: 'POST', headers: { cookie, 'sec-fetch-site': 'cross-site', 'content-type': 'application/x-www-form-urlencoded' }, body: `csrf=${csrf}` });
  assert.equal(crossSite.status, 403);
  const ok = await post(ctx.app, '/signout', { csrf }, cookie);
  assert.equal(ok.status, 303);
  const after = await ctx.app.request('/', { headers: { cookie } });
  assert.match(await after.text(), /Try it now/); // signed out: the front page, not the cases
});

test('the sign-in forms need their own token', async () => {
  const ctx = makeApp();
  const res = await post(ctx.app, '/signin', { email: OWNER });
  assert.equal(res.status, 403);
  const form = await openForm(ctx.app);
  const bad = await post(ctx.app, '/signin', { email: OWNER, csrf: 'forged' }, form.cookie);
  assert.equal(bad.status, 403);
  assert.equal(ctx.mails.length, 0);
});

test('a session ends after 30 days', async () => {
  const ctx = makeApp();
  const { cookie } = await signIn(ctx);
  ctx.clock.t += 31 * 24 * 3600_000;
  const res = await ctx.app.request('/settings', { headers: { cookie } });
  assert.equal(res.status, 303);
});

test('a nonsense address gets the same page and nothing is sent', async () => {
  const ctx = makeApp();
  const r = await requestCode(ctx, 'not an email');
  assert.equal(ctx.mails.length, 0);
  assert.match(await r.res.text(), /If that address can sign in/);
});

test('responses carry the safety headers', async () => {
  const { app } = makeApp();
  const res = await app.request('/signin');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('an earlier code still works after asking for a new one', async () => {
  const ctx = makeApp();
  const first = await requestCode(ctx);
  await requestCode(ctx);
  assert.equal(ctx.mails.length, 2);
  const code = first.mail.text.match(/\b(\d{6})\b/)[1];
  const res = await post(ctx.app, '/signin/code', { email: OWNER, code, csrf: first.form.csrf }, first.form.cookie);
  assert.equal(res.status, 303);
  assert.ok(cookieValue(res, '__Host-ft'));
});

test('wrong guesses count across every live code', async () => {
  const ctx = makeApp();
  const a = await requestCode(ctx);
  const b = await requestCode(ctx);
  const codes = [a, b].map((r) => r.mail.text.match(/\b(\d{6})\b/)[1]);
  let wrong = '000000';
  while (codes.includes(wrong)) wrong = String(Number(wrong) + 1).padStart(6, '0');
  for (let i = 0; i < 5; i++) await post(ctx.app, '/signin/code', { email: OWNER, code: wrong, csrf: b.form.csrf }, b.form.cookie);
  for (const code of codes) {
    const res = await post(ctx.app, '/signin/code', { email: OWNER, code, csrf: b.form.csrf }, b.form.cookie);
    assert.equal(cookieValue(res, '__Host-ft'), null);
  }
});

test('after signing in, the other codes and links stop working', async () => {
  const ctx = makeApp();
  const a = await requestCode(ctx);
  const b = await requestCode(ctx);
  const codeB = b.mail.text.match(/\b(\d{6})\b/)[1];
  await post(ctx.app, '/signin/code', { email: OWNER, code: codeB, csrf: b.form.csrf }, b.form.cookie);
  const codeA = a.mail.text.match(/\b(\d{6})\b/)[1];
  const viaCode = await post(ctx.app, '/signin/code', { email: OWNER, code: codeA, csrf: a.form.csrf }, a.form.cookie);
  assert.equal(cookieValue(viaCode, '__Host-ft'), null);
  const viaLink = await ctx.app.request(new URL(a.mail.text.match(/https:\/\/\S+/)[0]).pathname);
  assert.equal(cookieValue(viaLink, '__Host-ft'), null);
});
