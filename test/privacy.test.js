import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, signIn, requestCode, OWNER } from './helpers.js';

// Private data must never reach a signed-out visitor.
test('no public page or answer shows private data', async () => {
  const ctx = makeApp();
  ctx.db.prepare("INSERT INTO users (email, created_at) VALUES ('x@example.test','n')").run();
  ctx.db.prepare(`INSERT INTO cases (user_id,title,other_party,other_party_email,what_is_owed,created_at,updated_at)
    VALUES (1,'SECRET-TITLE','SECRET-PARTY','secret@party.example','SECRET-OWED','n','n')`).run();
  ctx.db.prepare("INSERT INTO messages (case_id,direction,text,at) VALUES (1,'in','SECRET-REPLY','n')").run();
  const pages = ['/demo', '/signin', '/healthz', '/signin/not-a-token', '/assets/app.js'];
  for (const p of pages) {
    const body = await (await ctx.app.request(p)).text();
    for (const secret of ['SECRET-TITLE', 'SECRET-PARTY', 'secret@party', 'SECRET-OWED', 'SECRET-REPLY', OWNER]) {
      assert.ok(!body.includes(secret), `${p} shows ${secret}`);
    }
  }
  for (const k of ['email', 'tick']) {
    const body = await (await ctx.app.request(`/hooks/${k}`, { method: 'POST' })).text();
    assert.ok(!body.includes('SECRET'));
  }
});

test('the demo page is open and has no sign-in cookie or form data', async () => {
  const { app } = makeApp();
  const res = await app.request('/demo');
  assert.equal(res.status, 200);
  assert.equal(res.headers.getSetCookie().length, 0);
  assert.match(await res.text(), /until there(?:'|&#39;)s an outcome/);
});

test('the sign-in page never says whether an address is allowed', async () => {
  const ctx = makeApp();
  const { res } = await requestCode(ctx, 'someone@else.test');
  const html = await res.text();
  assert.ok(!/not allowed|unknown|no account|not found/i.test(html));
  assert.match(html, /If that address can sign in/);
});

test('no key or token appears in the source', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (['node_modules', '.git', 'data', 'test'].includes(f)) continue; statSync(p).isDirectory() ? walk(p) : files.push(p); } };
  walk(new URL('..', import.meta.url).pathname);
  for (const f of files) {
    if (/package-lock|\.jpg$/.test(f)) continue;
    const text = readFileSync(f, 'utf8');
    assert.ok(!/sk-[A-Za-z0-9_-]{20,}|am_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{20,}/.test(text), `possible key in ${f}`);
  }
});
