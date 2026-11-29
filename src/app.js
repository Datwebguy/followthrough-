import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { page, esc } from './layout.js';
import { createAuth, LINK_MINUTES } from './auth.js';
import { hit } from './ratelimit.js';
import { getSetting } from './settings.js';
import { randomToken, safeEqual, sha256 } from './util.js';

const SESSION_COOKIE = '__Host-ft';
const FORM_COOKIE = '__Host-ft-form';
const here = dirname(fileURLToPath(import.meta.url));
const appJs = readFileSync(join(here, 'assets', 'app.js'), 'utf8');
const cookieBase = { path: '/', secure: true, httpOnly: true, sameSite: 'Lax' };

// Pages anyone may open. Everything else needs a signed-in session.
const OPEN_GET = (p) => p === '/signin' || p.startsWith('/signin/') || p === '/demo' || p === '/healthz' || p === '/assets/app.js';
const OPEN_POST = (p) => p === '/signin' || p === '/signin/code' || p === '/hooks/email' || p === '/hooks/tick';

export function createApp({ db, jobs, mailer, lease, now = Date.now, log = console.log }) {
  const auth = createAuth({ db, now });
  const app = new Hono();

  // --- headers on every response ---------------------------------------------------
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Cache-Control', 'no-store');
    c.header('Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  });

  // --- the gate: every page and action needs a session, except the open ones ----------
  app.use('*', async (c, next) => {
    const { method } = c.req;
    const path = c.req.path;
    const isRead = method === 'GET' || method === 'HEAD';
    if (isRead ? OPEN_GET(path) : OPEN_POST(method === 'POST' ? path : '')) return next();

    const session = auth.getSession(getCookie(c, SESSION_COOKIE));
    if (!session) {
      if (isRead) return c.redirect('/signin', 303);
      return c.text('Sign in first.', 401);
    }
    c.set('session', session);
    if (!isRead) {
      if (c.req.header('sec-fetch-site') === 'cross-site') return c.text('That request was blocked.', 403);
      const form = await c.req.parseBody().catch(() => ({}));
      if (!safeEqual(String(form.csrf ?? ''), session.csrf)) return c.text('That request was blocked. Go back and try again.', 403);
    }
    return next();
  });

  // --- sign-in -------------------------------------------------------------------------
  const visitor = (c) => (c.req.header('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';

  function signInPage(c, { stage = 'ask', email = '', error = '' } = {}) {
    const formToken = randomToken(16);
    setCookie(c, FORM_COOKIE, formToken, { ...cookieBase, maxAge: 3600 });
    const hidden = `<input type="hidden" name="csrf" value="${esc(formToken)}">`;
    const err = error ? `<p class="note">${esc(error)}</p>` : '';
    const ask = `<form method="post" action="/signin">${hidden}
      <label for="email">Your email</label>
      <input id="email" name="email" type="email" autocomplete="email" required value="${esc(email)}">
      <button type="submit">Send me a code</button></form>`;
    const enter = `<form method="post" action="/signin/code">${hidden}
      <input type="hidden" name="email" value="${esc(email)}">
      <label for="code">6-digit code</label>
      <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required>
      <button type="submit">Sign in</button></form>`;
    const body = stage === 'sent'
      ? `<h1>Check your email</h1><div class="card"><p>If that address can sign in, a 6-digit code and a sign-in link are on their way. Each works once and lasts ${LINK_MINUTES} minutes.</p>${enter}</div>
         <p class="soft">Didn't get it? <a href="/signin">Ask for a new one</a>.</p>`
      : `<h1>Sign in</h1>${err}<div class="card"><p>We'll email you a code and a link.</p>${ask}</div>`;
    const withError = stage === 'code-error'
      ? `<h1>Check your email</h1>${err}<div class="card">${enter}</div><p class="soft"><a href="/signin">Ask for a new code</a>.</p>`
      : body;
    return c.html(page('Sign in', withError));
  }

  const formOk = async (c) => {
    const form = await c.req.parseBody().catch(() => ({}));
    const cookie = getCookie(c, FORM_COOKIE);
    return cookie && safeEqual(String(form.csrf ?? ''), cookie) ? form : null;
  };

  app.get('/signin', (c) => signInPage(c));

  app.post('/signin', async (c) => {
    const form = await formOk(c);
    if (!form) return c.text('That request was blocked. Go back and try again.', 403);
    const email = String(form.email ?? '').slice(0, 254);
    const mail = auth.startSignIn(email, visitor(c));
    if (mail) {
      const base = getSetting(db, 'public_url');
      const link = base ? `\n\nOr open this link on this phone:\n${base.replace(/\/$/, '')}/signin/${mail.token}` : '';
      // Sent in the background so the page looks and feels the same for every address.
      lease('signin-email', () => mailer.send({
        to: mail.to,
        subject: 'Your Followthrough sign-in',
        text: `Your sign-in code is ${mail.code}.${link}\n\nThe code and the link each work once and last ${LINK_MINUTES} minutes. If you didn't ask for this, you can ignore this email.`,
        idempotencyKey: sha256(mail.token),
      }), log).catch((err) => log(`sign-in email not sent: ${err.message}`));
    }
    return signInPage(c, { stage: 'sent', email });
  });

  const startSession = (c, session) => {
    setCookie(c, SESSION_COOKIE, session.token, { ...cookieBase, maxAge: session.maxAgeSeconds });
    deleteCookie(c, FORM_COOKIE, { path: '/', secure: true });
    return c.redirect('/', 303);
  };

  app.post('/signin/code', async (c) => {
    const form = await formOk(c);
    if (!form) return c.text('That request was blocked. Go back and try again.', 403);
    const session = auth.verifyCode(String(form.email ?? ''), String(form.code ?? ''), visitor(c));
    if (session) return startSession(c, session);
    return signInPage(c, { stage: 'code-error', email: String(form.email ?? '').slice(0, 254),
      error: "That didn't work. Check the code, or ask for a new one." });
  });

  app.get('/signin/:token', (c) => {
    const session = auth.verifyToken(c.req.param('token'));
    if (session) return startSession(c, session);
    return signInPage(c, { error: 'That link has expired or was already used. Ask for a new one.' });
  });

  app.post('/signout', (c) => {
    auth.endSession(getCookie(c, SESSION_COOKIE));
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: true });
    return c.redirect('/signin', 303);
  });

  // --- pages -----------------------------------------------------------------------------
  const oneLiner = "Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.";

  app.get('/', (c) => {
    const s = c.get('session');
    const nav = `<form method="post" action="/signout"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><button class="quiet" type="submit">Sign out</button></form>`;
    return c.html(page('Home', `<h1>Followthrough</h1><div class="card"><p>${esc(oneLiner)}</p></div>`, { nav }));
  });

  // Public, and holds nothing private: only how it works.
  app.get('/demo', (c) => c.html(page('How it works', `<h1>How Followthrough works</h1>
<div class="card"><p>${esc(oneLiner)}</p></div>
<div class="card"><h2>What it's for</h2>
<p>Followthrough is for situations where someone owes you something or hasn't delivered what they promised. It might be money, a refund, a payment, a response, a decision, a service or an action.</p></div>
<div class="card"><h2>How it goes</h2><ol>
<li>Tell Followthrough what you're waiting on.</li>
<li>Attach your proof.</li>
<li>Followthrough prepares an email.</li>
<li>You approve the email. Followthrough sends it from its own email address.</li>
<li>Followthrough reads the response, explains what they said and recommends the next step.</li>
<li>If there's no response, it prepares another email for your approval. It also tracks relevant deadlines.</li>
<li>You get an outcome.</li></ol></div>
<p class="soft">Nothing is sent without your approval. <a href="/signin">Sign in</a></p>`)));

  app.get('/healthz', (c) => c.json({ ok: true }));
  app.get('/assets/app.js', (c) => c.body(appJs, 200, { 'Content-Type': 'text/javascript; charset=utf-8' }));

  // --- doorbells: take no input, only start a check ------------------------------------
  // The request body is never read. They answer at once and the work runs on its own.
  function doorbell(kind, limit) {
    app.post(`/hooks/${kind}`, (c) => {
      const length = Number(c.req.header('content-length') ?? 0);
      if (length > 10_000) return c.json({ ok: false }, 413);
      if (!hit(db, `hook:${kind}`, limit, 60, now())) return c.json({ ok: false }, 429);
      const { started } = jobs.ring(kind);
      return c.json({ ok: true, started }, 202);
    });
  }
  doorbell('email', 30);
  doorbell('tick', 6);

  return app;
}
