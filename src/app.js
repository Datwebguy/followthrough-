import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { page, esc } from './layout.js';
import { favicon } from './brand.js';
import { icon } from './icons.js';
import { FONTS } from './fonts.js';
import { createAuth, LINK_MINUTES } from './auth.js';
import { hit } from './ratelimit.js';
import { getSetting } from './settings.js';
import { randomToken, safeEqual, sha256 } from './util.js';
import { createCases } from './cases.js';
import { homePage, newCasePage, casePage, caseList, settingsPage } from './views.js';
import { saveProof } from './proof.js';
import { createDrafts } from './drafts.js';
import { createMailSync } from './mailsync.js';
import { createNotify } from './notify.js';
import { createTimers } from './timers.js';
import { createTry } from './trymode.js';
import { landingPage, tryStartPage, tryRunPage, connectorLine, OWED } from './public.js';
import { flow } from './flow.js';

const SESSION_COOKIE = '__Host-ft';
// Per person, so one account can't misuse the service or run up costs.
const CASES_PER_DAY = 20;
const WRITER_PER_HOUR = 30;
const FORM_COOKIE = '__Host-ft-form';
const here = dirname(fileURLToPath(import.meta.url));
const appJs = readFileSync(join(here, 'assets', 'app.js'), 'utf8');
const cookieBase = { path: '/', secure: true, httpOnly: true, sameSite: 'Lax' };

// Pages anyone may open. Everything else needs a signed-in session.
const OPEN_GET = (p) => p === '/' || p === '/try' || /^\/try\/[\w-]+$/.test(p) || p === '/signin' || p.startsWith('/signin/') || p === '/demo' || p === '/healthz' || p === '/assets/app.js' || p.startsWith('/assets/fonts/') || p === '/favicon.svg';
const OPEN_POST = (p) => p === '/try' || /^\/try\/[\w-]+\/reply$/.test(p) || p === '/signin' || p === '/signin/code' || p === '/hooks/email' || p === '/hooks/tick';

export function createApp({ db, jobs, mailer, lease, writer, uploadsDir, box = null, connectors = async () => [], now = Date.now, log = console.log }) {
  const auth = createAuth({ db, now });
  const cases = createCases({ db, now });
  const drafts = createDrafts({ db, cases, writer, mailer, now, log });
  // New mail is read when the email doorbell rings and on every 30 minute check.
  const notify = createNotify({ db, mailer, now, log });
  const mailSync = createMailSync({ db, mailer, writer, cases, drafts, now, log,
    notify: (kase) => notify(kase, `reply:${kase.id}:${db.prepare("SELECT MAX(at) FROM messages WHERE case_id = ? AND direction = 'in'").pluck().get(kase.id)}`,
      `${kase.other_party || 'They'} replied: ${kase.title}`, `${kase.other_party || 'They'} replied about "${kase.title}". Followthrough has explained it and suggested the next step.`) });
  const timers = createTimers({ db, cases, drafts, notify, now, log });
  jobs.on('email', () => mailSync.sync());
  jobs.on('tick', () => mailSync.sync());
  jobs.on('tick', () => timers.followUps());
  jobs.on('tick', () => timers.deadlines());
  jobs.on('tick', () => notify.retry());
  if (box) jobs.on('tick', () => box.sync());
  const userName = (id) => db.prepare('SELECT name FROM users WHERE id = ?').pluck().get(id) ?? '';

  // Work for the writer runs in the background, holding the Sprite awake, so no page waits on it.
  const running = new Set();
  function background(name, fn) {
    const p = lease(name, fn, log).catch((err) => log(`${name}: ${err.message}`)).finally(() => running.delete(p));
    running.add(p);
    return p;
  }

  function readCase(caseId) {
    cases.setWorking(caseId, 'reading');
    return background('read-case', async () => {
      try {
        const kase = db.prepare('SELECT description FROM cases WHERE id = ?').get(caseId);
        cases.applyReading(caseId, await writer.extractCase(kase.description, new Date(now()).toISOString().slice(0, 10)));
        cases.setWorking(caseId, null);
      } catch (err) {
        cases.setWorking(caseId, null, "Followthrough couldn't read this just now. Fill in the details yourself, or try again.");
        throw err;
      }
    });
  }
  const app = new Hono();

  // --- headers on every response ---------------------------------------------------
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
    if (!c.res.headers.has('Content-Security-Policy')) {
      c.header('Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; font-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    }
  });

  // --- the gate: every page and action needs a session, except the open ones ----------
  app.use('*', async (c, next) => {
    const { method } = c.req;
    const path = c.req.path;
    const isRead = method === 'GET' || method === 'HEAD';
    if (isRead ? OPEN_GET(path) : OPEN_POST(method === 'POST' ? path : '')) {
      const maybe = isRead ? auth.getSession(getCookie(c, SESSION_COOKIE)) : null;
      if (maybe) c.set('session', maybe);
      return next();
    }

    const session = auth.getSession(getCookie(c, SESSION_COOKIE));
    if (!session) {
      if (isRead) return c.redirect('/signin', 303);
      return c.text('Sign in first.', 401);
    }
    c.set('session', session);
    if (!isRead) {
      if (c.req.header('sec-fetch-site') === 'cross-site') return c.text('That request was blocked.', 403);
      const form = await c.req.parseBody({ all: true }).catch(() => ({}));
      if (!safeEqual(String(form.csrf ?? ''), session.csrf)) return c.text('That request was blocked. Go back and try again.', 403);
      c.set('form', form);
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
      <input id="email" name="email" type="email" autocomplete="email" required placeholder="you@example.com" aria-label="Your email" value="${esc(email)}">
      <button class="wide" type="submit">Email me a code</button></form>`;
    const enter = `<form method="post" action="/signin/code">${hidden}
      <input type="hidden" name="email" value="${esc(email)}">
      <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required placeholder="6-digit code" aria-label="6-digit code" style="font:600 22px var(--mono);letter-spacing:.3em;text-align:center">
      <button class="wide" type="submit">Sign in</button></form>`;
    const body = stage === 'sent'
      ? `<h1 style="margin-top:22px">Check your email</h1><div class="card"><p class="soft">If that address can sign in, a 6-digit code and a link are on their way. Each works once, for ${LINK_MINUTES} minutes.</p>${enter}</div>
<p class="soft small"><a href="/signin">Send a new code</a></p>`
      : `<h1 style="margin-top:28px">Sign in or create an account</h1>
<p class="soft" style="margin-top:-4px">We email you a code. No password.</p>
${err}<div class="card">${ask}</div>
<a class="btn ghost wide" href="/try">Try it now, no account needed</a>`;
    const withError = stage === 'code-error'
      ? `<h1 style="margin-top:22px">Check your email</h1>${err}<div class="card">${enter}</div><p class="soft small"><a href="/signin">Send a new code</a></p>`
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

  // The signed-in frame: who is signed in and how many cases need them.
  const shellFor = (c, active) => {
    const s = c.get('session');
    const name = userName(s.userId);
    const initials = (name ? name.split(/\s+/).map((w) => w[0]).join('') : s.email[0]).slice(0, 2).toUpperCase();
    const needs = db.prepare("SELECT COUNT(*) FROM cases WHERE user_id = ? AND status = 'needs_you'").pluck().get(s.userId);
    refreshProviders();
    return { initials, needs, active, email: s.email, csrf: s.csrf, conns: connectorLine(providers) };
  };
  // Which Sprites connectors are live, read from the gateway now and then (names only).
  let providers = [];
  let providersAt = 0;
  const refreshProviders = () => {
    if (now() - providersAt < 5 * 60_000) return;
    providersAt = now();
    connectors().then((list) => { providers = list; }).catch(() => {});
  };
  const TAB_OK = new Set(['needs_you', 'waiting', 'closed']);
  const draftFor = (caseId) => drafts.pendingFor(caseId);

  const stats = () => db.prepare(`SELECT (SELECT COUNT(*) FROM cases) AS cases,
    (SELECT COUNT(*) FROM drafts WHERE status = 'sent') AS sent,
    (SELECT COUNT(*) FROM messages WHERE direction = 'in' AND explanation IS NOT NULL) AS replies,
    (SELECT COUNT(*) FROM drafts WHERE kind = 'follow_up') AS followups`).get();

  app.get('/', (c) => {
    const s = c.get('session');
    if (!s) { refreshProviders(); return c.html(landingPage({ stats: stats(), providers })); }
    const tab = TAB_OK.has(c.req.query('tab')) ? c.req.query('tab') : 'needs_you';
    return c.html(homePage(s, cases.list(s.userId), cases.gotBack(s.userId), { tab, shell: shellFor(c, 'cases'), draftFor }));
  });

  app.get('/cases', (c) => c.redirect('/', 303));

  app.get('/new', (c) => c.html(newCasePage(c.get('session'), { shell: shellFor(c, 'new') })));

  app.get('/settings', (c) => {
    const s = c.get('session');
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(s.userId);
    return c.html(settingsPage(s, user, { shell: shellFor(c, 'you'), saved: c.req.query('saved') === '1' }));
  });

  app.post('/settings', (c) => {
    const s = c.get('session');
    const name = String(c.get('form').name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (name) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, s.userId);
    return c.redirect('/settings?saved=1', 303);
  });

  const filesFrom = (form) => [form.proof].flat().filter((f) => f && typeof f === 'object' && typeof f.arrayBuffer === 'function' && f.size > 0);

  async function storeProof(caseId, files) {
    const problems = [];
    for (const f of files.slice(0, 5)) {
      const saved = await saveProof(uploadsDir, caseId, f).catch((err) => ({ error: err.message }));
      if (saved.error) problems.push(`${f.name}: ${saved.error}`);
      else cases.addEvidence(caseId, saved);
    }
    if (files.length > 5) problems.push('Only the first 5 files were added.');
    if (box) background('box-copy', () => box.sync());
    return problems;
  }

  app.post('/cases', async (c) => {
    const s = c.get('session');
    const form = c.get('form');
    const sentence = String(form.sentence ?? '').trim().slice(0, 2000);
    if (sentence.length < 10) return c.html(newCasePage(s, { sentence, error: 'Tell Followthrough a little more about what you are waiting on.', shell: shellFor(c, 'new') }));
    if (!hit(db, `cases:user:${s.userId}`, CASES_PER_DAY, 86400, now())) {
      return c.html(newCasePage(s, { sentence, error: "You've started the most cases allowed for today. Try again tomorrow.", shell: shellFor(c, 'new') }));
    }
    const id = cases.start(s.userId, sentence);
    const problems = await storeProof(id, filesFrom(form));
    for (const p of problems) cases.event(id, 'proof_problem', `Not added: ${p}`);
    readCase(id);
    return c.redirect(`/cases/${id}`, 303);
  });

  app.post('/cases/:id/read', (c) => {
    const kase = caseOr404(c);
    if (!kase) return notFound(c);
    if (!hit(db, `writer:user:${kase.user_id}`, WRITER_PER_HOUR, 3600, now())) return c.redirect(`/cases/${kase.id}`, 303);
    if (!kase.details_confirmed && !kase.working) readCase(kase.id);
    return c.redirect(`/cases/${kase.id}`, 303);
  });

  const caseOr404 = (c) => {
    const id = Number(c.req.param('id'));
    return Number.isInteger(id) ? cases.get(c.get('session').userId, id) : null;
  };
  const notFound = (c) => c.html(page('Not found', '<h1>That case could not be found</h1><p><a href="/">Back to your cases</a></p>', { shell: c.get('session') ? shellFor(c, 'cases') : null, solo: true }), 404);
  const caseView = (c, kase, extra = {}) => c.html(casePage(c.get('session'), kase, {
    deadlines: cases.deadlines(kase.id), evidence: cases.evidence(kase.id), events: cases.events(kase.id),
    needName: !userName(c.get('session').userId),
    draft: drafts.pendingFor(kase.id), hasAnyDraft: drafts.forCase(kase.id).length > 0,
    sent: db.prepare('SELECT * FROM messages WHERE case_id = ? ORDER BY at').all(kase.id),
    tab: ['now', 'emails', 'proof', 'details', 'close'].includes(c.req.query('tab')) ? c.req.query('tab') : 'now',
    list: caseList(cases.list(c.get('session').userId), { tab: kase.status, selectedId: kase.id, draftFor }),
    shell: shellFor(c, 'cases'),
    ...extra,
  }), extra.errors?.length ? 422 : 200);

  // Writes a draft in the background. A failure is recorded in plain words; the user can ask again.
  function writeDraft(userId, caseId, kind) {
    cases.setWorking(caseId, 'writing');
    return background('write-email', async () => {
      try {
        await drafts.prepare(userId, caseId, kind);
        cases.setWorking(caseId, null);
      } catch (err) {
        cases.setWorking(caseId, null, "The email couldn't be written just now. Try again in a minute.");
        cases.event(caseId, 'draft_failed', "The email couldn't be written just now.");
        throw err;
      }
    });
  }

  app.get('/cases/:id', (c) => {
    const kase = caseOr404(c);
    return kase ? caseView(c, kase, { editing: c.req.query('edit') === '1' && !kase.working, checked: c.req.query('checked') === '1' }) : notFound(c);
  });

  app.post('/cases/:id/details', async (c) => {
    const kase = caseOr404(c);
    if (!kase) return notFound(c);
    if (kase.working === 'reading') return c.redirect(`/cases/${kase.id}`, 303);
    const s = c.get('session');
    const form = c.get('form');
    const name = String(form.your_name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const nameMissing = !userName(s.userId) && !name ? ['Add your name, so the emails can be signed.'] : [];
    const result = cases.saveDetails(s.userId, kase.id, form, nameMissing);
    if (result.errors) return caseView(c, { ...kase, ...form }, { errors: result.errors });
    if (name && !userName(s.userId)) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, s.userId);
    // The first time the details are confirmed, the first email is written straight away.
    if (!kase.details_confirmed && drafts.forCase(kase.id).length === 0) writeDraft(s.userId, kase.id, 'first');
    return c.redirect(`/cases/${kase.id}`, 303);
  });

  app.post('/cases/:id/draft', async (c) => {
    const kase = caseOr404(c);
    if (!kase) return notFound(c);
    if (kase.details_confirmed && !drafts.pendingFor(kase.id) && !kase.working && hit(db, `writer:user:${kase.user_id}`, WRITER_PER_HOUR, 3600, now())) {
      const last = db.prepare('SELECT direction FROM messages WHERE case_id = ? ORDER BY at DESC LIMIT 1').pluck().get(kase.id);
      writeDraft(c.get('session').userId, kase.id, last === 'in' ? 'reply' : drafts.forCase(kase.id).some((d) => d.status === 'sent') ? 'follow_up' : 'first');
    }
    return c.redirect(`/cases/${kase.id}`, 303);
  });

  // Draft actions. Each checks that the draft belongs to the signed-in user.
  const draftAction = (fn) => async (c) => {
    const s = c.get('session');
    const id = Number(c.req.param('id'));
    const d = Number.isInteger(id) ? drafts.owned(s.userId, id) : null;
    if (!d) return notFound(c);
    await fn(s, d, c.get('form'));
    return c.redirect(`/cases/${d.case_id}`, 303);
  };
  app.post('/drafts/:id/edit', draftAction((s, d, f) => drafts.edit(s.userId, d.id, f)));
  app.post('/drafts/:id/reject', draftAction((s, d) => drafts.reject(s.userId, d.id)));
  app.post('/drafts/:id/approve', draftAction((s, d) => lease('send-email', () => drafts.approve(s.userId, d.id), log)));
  app.post('/drafts/:id/retry', draftAction((s, d) => lease('send-email', () => drafts.retry(s.userId, d.id), log)));

  app.post('/cases/:id/close', (c) => {
    const kase = caseOr404(c);
    if (!kase) return notFound(c);
    const r = cases.close(c.get('session').userId, kase.id, c.get('form'));
    if (r.errors) return caseView(c, kase, { tab: 'close', closeErrors: r.errors });
    return c.redirect(`/cases/${kase.id}`, 303);
  });

  app.post('/cases/:id/reopen', (c) => {
    const kase = caseOr404(c);
    if (!kase) return notFound(c);
    cases.reopen(c.get('session').userId, kase.id);
    return c.redirect(`/cases/${kase.id}`, 303);
  });

  app.post('/cases/:id/delete', async (c) => {
    const kase = caseOr404(c);
    if (!kase) return notFound(c);
    if (String(c.get('form').confirm ?? '') !== 'yes') return c.redirect(`/cases/${kase.id}?tab=details`, 303);
    const files = cases.remove(c.get('session').userId, kase.id) ?? [];
    const { rm } = await import('node:fs/promises');
    for (const f of files) if (f.startsWith(uploadsDir)) await rm(f, { force: true }).catch(() => {});
    return c.redirect('/?deleted=1', 303);
  });

  // "Check for a reply now": starts the same mail check the doorbell starts.
  app.post('/cases/:id/check', (c) => {
    const kase = caseOr404(c);
    if (!kase) return notFound(c);
    if (hit(db, `check:user:${kase.user_id}`, 6, 60, now())) jobs.ring('email');
    return c.redirect(`/cases/${kase.id}?checked=1`, 303);
  });

  app.post('/cases/:id/evidence', async (c) => {
    const kase = caseOr404(c);
    if (!kase) return notFound(c);
    const problems = await storeProof(kase.id, filesFrom(c.get('form')));
    for (const p of problems) cases.event(kase.id, 'proof_problem', `Not added: ${p}`);
    return c.redirect(`/cases/${kase.id}`, 303);
  });

  app.get('/cases/:id/proof/:pid', async (c) => {
    const item = cases.evidenceItem(c.get('session').userId, Number(c.req.param('id')), Number(c.req.param('pid')));
    if (!item?.local_path) return notFound(c);
    const { readFile } = await import('node:fs/promises');
    const data = await readFile(item.local_path).catch(() => null);
    if (!data) return notFound(c);
    return c.body(data, 200, {
      'Content-Type': item.mime || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${item.name.replace(/[^\w. -]/g, '_')}"`,
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    });
  });

  // "Try it now": the real writer for visitors without an account. Nothing is sent or kept beyond a day.
  const tryMode = createTry({ db, writer, background, now, log });
  const tryForm = (c) => { const t = randomToken(16); setCookie(c, FORM_COOKIE, t, { ...cookieBase, maxAge: 3600 }); return t; };
  app.get('/try', (c) => c.html(tryStartPage({ formToken: tryForm(c) })));
  app.post('/try', async (c) => {
    const form = await formOk(c);
    if (!form) return c.text('That request was blocked. Go back and try again.', 403);
    const f = (k, max) => String(form[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
    const v = { who: f('who', 80), their_email: f('their_email', 120).toLowerCase(), owed: f('owed', 20), amount: f('amount', 20), happened: f('happened', 800), name: f('name', 60) };
    const owedText = Object.fromEntries(OWED)[v.owed] ?? '';
    // An example is used as it is; otherwise the labelled fields become one plain description.
    const sentence = f('example', 1000) || [v.who && owedText ? `I am waiting on ${v.who} for ${owedText.toLowerCase()}.` : '', v.amount ? `The amount is ${v.amount}.` : '', v.happened].filter(Boolean).join(' ');
    if (!f('example', 1000) && (!v.who || v.happened.length < 5)) {
      return c.html(tryStartPage({ formToken: tryForm(c), v, error: 'Fill in who you are waiting on and what happened.' }));
    }
    const email = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(v.their_email) ? v.their_email : '';
    const r = tryMode.start(sentence, v.name, visitor(c), f('example', 1000) ? {} : { other_party: v.who, other_party_email: email });
    if (r.limited) return c.html(tryStartPage({ formToken: tryForm(c), v, error: 'Lots of people are trying it right now. Try again in a little while.' }));
    return c.redirect(`/try/${r.token}`, 303);
  });
  app.get('/try/:token', (c) => {
    const run = tryMode.get(c.req.param('token'));
    if (!run) return c.redirect('/try', 303);
    return c.html(tryRunPage({ run, formToken: tryForm(c), token: c.req.param('token') }));
  });
  app.post('/try/:token/reply', async (c) => {
    const form = await formOk(c);
    if (!form) return c.text('That request was blocked. Go back and try again.', 403);
    const reply = String(form.reply ?? '').trim().slice(0, 4000);
    if (reply.length >= 5) tryMode.explain(c.req.param('token'), reply, visitor(c));
    return c.redirect(`/try/${c.req.param('token')}`, 303);
  });

  // Public, and holds nothing private: only how it works.
  app.get('/demo', (c) => c.html(page('How it works', `<p class="hero-t">How Followthrough works</p>
<p class="lead">${esc(oneLiner)}</p>
${flow()}
<div class="card">${[['file-text', "Tell Followthrough what you're waiting on."], ['paperclip', 'Attach your proof.'], ['pen-line', 'Followthrough prepares an email.'],
    ['circle-check', 'You approve the email. Followthrough sends it from its own email address.'], ['message-square-reply', 'Followthrough reads the response, explains what they said and recommends the next step.'],
    ['refresh-cw', "If there's no response, it prepares another email for your approval. It also tracks relevant deadlines."], ['flag', 'You get an outcome.']]
    .map(([ic, t]) => `<div class="k" style="justify-content:flex-start;gap:12px"><span style="color:var(--accent)">${icon(ic)}</span><b style="text-align:left;font-weight:500">${esc(t)}</b></div>`).join('')}</div>
<div class="row2"><a class="btn or" href="/try">Try it now</a><a class="btn ghost" href="/signin">Sign in</a></div>`, { publicNav: true })));

  app.get('/favicon.svg', (c) => c.body(favicon, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' }));
  app.get('/healthz', (c) => c.json({ ok: true }));
  app.get('/assets/fonts/:name', (c) => {
    const font = FONTS[c.req.param('name')];
    return font ? c.body(font, 200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=31536000, immutable' }) : c.text('Not found', 404);
  });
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

  // Any other address: a plain page that leads back, never a bare error.
  app.notFound((c) => c.html(page('Not found', `<h1 style="margin-top:22px">This page doesn't exist</h1>
<p class="soft">The link may be old or mistyped.</p><a class="btn wide" href="/">Go to your cases</a>`,
    { shell: c.get('session') ? shellFor(c, 'cases') : null, solo: true }), 404));

  app.idle = () => Promise.all([...running]);
  return app;
}
