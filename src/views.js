import { page, esc, logo } from './layout.js';
import { icon } from './icons.js';
import { CATEGORIES } from './writer.js';

export const STATUS = { needs_you: 'Needs you', waiting: 'Waiting on them', closed: 'Closed' };
const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c, c[0].toUpperCase() + c.slice(1)]));

export const fmtDate = (s) => {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
export const fmtMoney = (amount, currency) => {
  try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount); }
  catch { return `${amount} ${currency}`; }
};
const money = (amount, currency) => (amount === null || amount === undefined ? '' : (currency ? fmtMoney(amount, currency) : String(amount)));

export const navFor = (s) => `<form method="post" action="/signout"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><button class="quiet" type="submit" aria-label="Sign out">${icon('log-out')}Sign out</button></form>`;
const csrfField = (s) => `<input type="hidden" name="csrf" value="${esc(s.csrf)}">`;

const STATUS_ICON = { needs_you: 'inbox', waiting: 'hourglass', closed: 'circle-check' };

function caseRow(c) {
  const owed = [c.what_is_owed, money(c.amount, c.currency)].filter(Boolean).join(' · ');
  const sub = c.working ? (c.working === 'reading' ? 'Reading what you wrote…' : 'Writing the email…')
    : [c.other_party, owed].filter(Boolean).join(' · ');
  return `<a class="case" href="/cases/${c.id}"><span class="ico ${c.status}">${icon(STATUS_ICON[c.status])}</span>
    <span class="main"><strong>${esc(c.title)}</strong><span class="sub">${esc(sub || 'Details to check')}</span></span>
    <span class="go">${icon('chevron-right')}</span></a>`;
}

export function homePage(s, cases, gotBack, name = '') {
  const n = (st) => cases.filter((c) => c.status === st).length;
  const back = gotBack.length ? gotBack.map((g) => esc(money(g.total, g.currency))).join(' + ') : '0';
  const stats = `<div class="stats">
<div class="stat"><b>${n('needs_you')}</b><span><i class="dot needs_you"></i>Needs you</span></div>
<div class="stat"><b>${n('waiting')}</b><span><i class="dot waiting"></i>Waiting</span></div>
<div class="stat"><b>${back}</b><span><i class="dot back"></i>Got back</span></div></div>`;
  const groups = ['needs_you', 'waiting', 'closed'].map((st) => {
    const items = cases.filter((c) => c.status === st);
    if (!items.length) return '';
    return `<div class="section"><span>${STATUS[st]}</span><span>${items.length}</span></div><div class="list">${items.map(caseRow).join('')}</div>`;
  }).join('');
  const hello = name ? `<p class="eyebrow">Hello, ${esc(name.split(' ')[0])}</p>` : '';
  const body = cases.length
    ? `${hello}<h1>Your cases</h1>
${stats}
<a class="btn wide" href="/new">${icon('plus')}Start a new case</a>
${groups}
<div class="section"><span>What you've got back</span></div>
<div class="card">${gotBack.length ? `<p class="total">${back}</p>` : '<p class="soft small" style="margin:0">Nothing recorded yet. When a case ends with money back, it shows here.</p>'}</div>`
    : `${hello}<h1>Your cases</h1>
<div class="card empty"><div class="big">${icon('inbox')}</div><h2 style="justify-content:center">Nothing here yet</h2>
<p>Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.</p>
<a class="btn wide" href="/new">${icon('plus')}Start a new case</a></div>`;
  return page('Home', body, { nav: navFor(s) });
}

export function newCasePage(s, { sentence = '', error = '' } = {}) {
  return page('New case', `<a class="back" href="/">${icon('chevron-left')}Your cases</a>
<h1>What are you waiting on?</h1>
<p class="lead">Money, a refund, a reply, a decision or something promised. Say it in your own words.</p>
${error ? `<p class="note">${esc(error)}</p>` : ''}
<form class="card" method="post" action="/cases" enctype="multipart/form-data" data-wait="Saving.">${csrfField(s)}
<label for="sentence">What happened</label>
<textarea id="sentence" name="sentence" rows="5" required maxlength="2000" placeholder="For example: I cancelled my subscription three months ago, but they are still charging me.">${esc(sentence)}</textarea>
<label for="proof">${icon('paperclip')} Your proof <span class="soft">(optional)</span></label>
<p class="hint">Receipts, screenshots, cancellation emails. Up to 5 files, 10 MB each.</p>
<input id="proof" name="proof" type="file" multiple accept="image/*,application/pdf,.txt,.eml,.doc,.docx">
<button class="wide" type="submit">Continue${icon('arrow-right')}</button>
</form>
<div class="card"><ul class="ticks small">
<li>${icon('shield-check')}<span>Nothing is sent without your approval.</span></li>
<li>${icon('mail')}<span>Emails go from Followthrough's own address, so yours stays private.</span></li>
<li>${icon('calendar')}<span>It keeps track of replies, follow-ups and deadlines for you.</span></li></ul></div>`, { nav: navFor(s) });
}

function detailsForm(s, c, deadlines, errors = [], needName = false) {
  const opt = CATEGORIES.map((k) => `<option value="${k}"${c.category === k ? ' selected' : ''}>${CATEGORY_LABEL[k]}</option>`).join('');
  const rows = [...deadlines.map((d) => ({ label: d.label, date: d.due_at.slice(0, 10) })), { label: '', date: '' }, { label: '', date: '' }]
    .map((d, i) => `<div class="pair"><input name="deadline_label_${i}" placeholder="What the date is" value="${esc(d.label)}" aria-label="What the date is">
      <input name="deadline_date_${i}" type="date" value="${esc(d.date)}" aria-label="Date"></div>`).join('');
  return `<form class="card" method="post" action="/cases/${c.id}/details">${csrfField(s)}
<h2>${c.details_confirmed ? 'Edit the details' : 'Check the details'}</h2>
${c.details_confirmed ? '' : '<p class="hint">Followthrough read these from what you wrote. Correct anything that is wrong.</p>'}
${errors.map((e) => `<p class="note">${esc(e)}</p>`).join('')}
${needName ? '<label for="your_name">Your name</label><p class="hint">Used to sign the emails Followthrough writes for you.</p><input id="your_name" name="your_name" required maxlength="80" autocomplete="name">' : ''}
<label for="title">Title</label><input id="title" name="title" required maxlength="80" value="${esc(c.title)}">
<label for="other_party">Who owes it</label><input id="other_party" name="other_party" maxlength="120" value="${esc(c.other_party)}">
<label for="other_party_email">Their email address</label><input id="other_party_email" name="other_party_email" type="email" value="${esc(c.other_party_email)}">
<label for="category">Category</label><select id="category" name="category">${opt}</select>
<label for="what_is_owed">What they owe you</label><input id="what_is_owed" name="what_is_owed" maxlength="200" value="${esc(c.what_is_owed)}">
<div class="pair"><div><label for="amount">Amount</label><input id="amount" name="amount" inputmode="decimal" value="${c.amount ?? ''}"></div>
<div><label for="currency">Currency</label><input id="currency" name="currency" maxlength="3" placeholder="e.g. USD" value="${esc(c.currency ?? '')}"></div></div>
<h2>Important dates</h2>
<p class="hint">Add the dates that matter, such as when you paid, cancelled or were promised something, and any deadline you know of.</p>
${rows}
<button class="wide" type="submit">${c.details_confirmed ? 'Save' : 'These are right'}</button>
</form>`;
}

function draftCard(s, c, d, hasAnyDraft) {
  if (!d) {
    if (!c.details_confirmed || c.status === 'closed') return '';
    return hasAnyDraft ? '' : `<div class="card"><h2>Email</h2><p class="soft">The first email isn't ready yet.</p>
<form method="post" action="/cases/${c.id}/draft">${csrfField(s)}<button class="wide" type="submit">Write the email</button></form></div>`;
  }
  const canSend = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.other_party_email || '');
  const kind = { first: 'First email', follow_up: 'Follow-up', reply: 'Your reply' }[d.kind];
  if (d.status === 'approved') {
    return `<div class="card"><h2>${kind}: sending</h2>${d.error ? `<p class="note">${esc(d.error)}</p>` : ''}
<div class="mail"><div class="head">To <b>${esc(d.to_addr)}</b><br>${esc(d.subject)}</div><pre>${esc(d.body)}</pre></div>
<form method="post" action="/drafts/${d.id}/retry">${csrfField(s)}<button class="wide" type="submit">Try sending again</button></form></div>`;
  }
  return `<div class="card"><h2>${icon('mail')}${kind}: check it, then approve</h2>
${d.error ? `<p class="note">${esc(d.error)}</p>` : ''}
${d.reason ? `<p class="soft small">${esc(d.reason)}</p>` : ''}
<form method="post" action="/drafts/${d.id}/edit">${csrfField(s)}
<div class="mail"><div class="head">From <b>Followthrough</b> &nbsp;·&nbsp; To <b>${canSend ? esc(c.other_party_email) : 'no address yet'}</b></div>
<div class="pad"><label for="subject">Subject</label><input id="subject" name="subject" maxlength="150" value="${esc(d.subject)}">
<label for="body">Email</label><textarea id="body" name="body" rows="14">${esc(d.body)}</textarea></div></div>
<button class="quiet" type="submit">${icon('pencil')}Save my changes</button></form>
<div class="actions">
${canSend
    ? `<form method="post" action="/drafts/${d.id}/approve" data-wait="Sending.">${csrfField(s)}<button class="wide" type="submit">${icon('send')}Approve and send</button></form>`
    : `<p class="note">Add their email address in the details to send this. <a href="/cases/${c.id}?edit=1">Add it</a></p>`}
<form method="post" action="/drafts/${d.id}/reject">${csrfField(s)}<button class="link" type="submit">Drop this email</button></form>
</div>
<p class="soft small" style="margin:12px 0 0">${icon('lock')} Nothing is sent until you approve. It goes from Followthrough's own address, once.</p></div>`;
}

export function casePage(s, c, { deadlines, evidence, events, errors = [], editing = false, needName = false, draft = null, hasAnyDraft = false, sent = [] }) {
  const facts = [
    ['Who owes it', c.other_party], ['Their email', c.other_party_email], ['Category', CATEGORY_LABEL[c.category]],
    ['What they owe you', c.what_is_owed], ['Amount', money(c.amount, c.currency)],
  ].filter(([, v]) => v).map(([k, v]) => `<p><span class="soft">${k}</span><span>${esc(v)}</span></p>`).join('');
  const reading = c.working === 'reading';
  const showForm = !reading && (!c.details_confirmed || editing || errors.length);
  const busy = reading
    ? '<div class="card busy"><span class="spin" role="status" aria-label="Working"></span><div><h2>Reading what you wrote</h2><p class="soft small">This usually takes a few seconds. This page updates by itself.</p></div></div>'
    : c.working === 'writing'
      ? '<div class="card busy"><span class="spin" role="status" aria-label="Working"></span><div><h2>Writing the email</h2><p class="soft small">This usually takes a few seconds. This page updates by itself.</p></div></div>'
      : '';
  const retry = !c.working && c.work_error
    ? `<div class="card"><p class="note">${esc(c.work_error)}</p><form method="post" action="/cases/${c.id}/${c.details_confirmed ? 'draft' : 'read'}">${csrfField(s)}<button class="wide" type="submit">Try again</button></form></div>`
    : '';
  const dates = deadlines.length
    ? deadlines.map((d) => `<p>${esc(fmtDate(d.due_at))}: ${esc(d.label)}${d.confirmed ? '' : ' <span class="soft">(not confirmed yet)</span>'}</p>`).join('')
    : '<p class="soft">No dates yet.</p>';
  const proof = evidence.length
    ? evidence.map((e) => `<p><a href="/cases/${c.id}/proof/${e.id}">${esc(e.name)}</a></p>`).join('')
    : '<p class="soft">No proof attached yet.</p>';
  const timeline = events.map((e) => `<p><span class="when">${esc(fmtDate(e.at))}</span>${esc(e.detail)}</p>`).join('');
  const stage = c.status === 'closed' ? 5 : sent.some((m) => m.direction === 'in') ? 4 : sent.length ? 3 : c.details_confirmed ? 2 : 1;
  const stepper = `<div class="steps" aria-label="Progress">${['Described', 'Checked', 'Sent', 'Reply', 'Outcome']
    .map((label, i) => `<div class="${i + 1 < stage ? 'done' : i + 1 === stage ? 'now' : ''}"><i></i><span>${label}</span></div>`).join('')}</div>`;
  return page(c.title, `<a class="back" href="/">${icon('chevron-left')}Your cases</a>
<h1>${esc(c.title)}</h1>
<span class="tag ${c.status}"><i class="dot ${c.status}"></i>${STATUS[c.status]}</span>
${stepper}
<div class="card"><h2>${icon('file-text')}In your words</h2><p class="quote">${esc(c.description)}</p></div>
${busy}${retry}
${c.working ? '' : draftCard(s, c, draft, hasAnyDraft)}
${showForm ? detailsForm(s, c, deadlines, errors, needName) : `<div class="card"><h2>${icon('file-text')}Details</h2><div class="facts">${facts}</div><p style="margin-top:10px"><a href="/cases/${c.id}?edit=1">Edit the details</a></p></div>
<div class="card"><h2>${icon('calendar')}Important dates</h2>${dates}</div>`}
<div class="card"><h2>${icon('paperclip')}Proof</h2>${proof}
<form method="post" action="/cases/${c.id}/evidence" enctype="multipart/form-data">${csrfField(s)}
<label for="more">Add proof</label><input id="more" name="proof" type="file" multiple accept="image/*,application/pdf,.txt,.eml,.doc,.docx">
<button class="quiet" type="submit">${icon('plus')}Add</button></form></div>
${sent.length ? `<div class="card"><h2>${icon('mail')}Emails</h2>${sent.map((m) => `<details><summary>${m.direction === 'out' ? 'You' : esc(c.other_party || 'Them')}, ${esc(fmtDate(m.at))}: ${esc(m.subject)}</summary><pre class="mail">${esc(m.text)}</pre></details>`).join('')}</div>` : ''}
<div class="card"><h2>${icon('clock')}What has happened</h2><div class="timeline">${timeline}</div></div>`, { nav: navFor(s), refresh: c.working ? 2 : 0 });
}
