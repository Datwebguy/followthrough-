import { page, esc } from './layout.js';
import { icon } from './icons.js';
import { CATEGORIES } from './writer.js';

export const STATUS = { needs_you: 'Needs you', waiting: 'Waiting on them', closed: 'Done' };
const STATUS_ICON = { needs_you: 'inbox', waiting: 'hourglass', closed: 'circle-check' };
const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c, c[0].toUpperCase() + c.slice(1)]));

export const fmtDate = (s, withYear = true) => {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s ?? '') ? `${s}T00:00:00Z` : s);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
};
export const fmtMoney = (amount, currency) => {
  try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount); }
  catch { return `${amount} ${currency}`; }
};
const money = (amount, currency) => (amount === null || amount === undefined ? '' : (currency ? fmtMoney(amount, currency) : String(amount)));
const csrfField = (s) => `<input type="hidden" name="csrf" value="${esc(s.csrf)}">`;
const addDays = (iso, days) => new Date(Date.parse(iso) + days * 86400_000).toISOString();

// One short line saying what happens next on a case.
export function nextLine(c, draft) {
  if (c.working === 'reading') return 'Reading what you wrote…';
  if (c.working === 'writing') return 'Writing the email…';
  if (c.status === 'closed') return c.outcome || 'Done';
  if (!c.details_confirmed) return 'Check the details';
  if (draft?.status === 'pending') return draft.kind === 'reply' ? 'Approve your reply' : `Approve the email${c.other_party ? ` to ${c.other_party}` : ''}`;
  if (c.status === 'needs_you' && c.last_reply_at) return `${c.other_party || 'They'} replied`;
  if (c.status === 'waiting' && c.last_sent_at) return `Sent ${fmtDate(c.last_sent_at, false)} · follow-up ${fmtDate(addDays(c.last_sent_at, c.follow_up_days), false)}`;
  return c.other_party || 'Open the case';
}

function caseRow(c, { selected = false, draft = null } = {}) {
  return `<a class="case${selected ? ' sel' : ''}" href="/cases/${c.id}"><span class="ico ${c.status}">${icon(STATUS_ICON[c.status])}</span>
<span class="t"><strong>${esc(c.title)}</strong><small>${esc(nextLine(c, draft))}</small></span><span class="go">${icon('chevron-right')}</span></a>`;
}

const TABS = [['needs_you', 'Needs you'], ['waiting', 'Waiting'], ['closed', 'Done']];

// The case list with its tabs. Used on the home page and beside a case on wide screens.
export function caseList(cases, { tab = 'needs_you', selectedId = null, draftFor = () => null } = {}) {
  const n = (st) => cases.filter((c) => c.status === st).length;
  const items = cases.filter((c) => c.status === tab);
  const seg = `<div class="seg">${TABS.map(([k, l]) => `<a class="${k === tab ? 'on' : ''}" href="/?tab=${k}">${l}${n(k) ? `<em>${n(k)}</em>` : ''}</a>`).join('')}</div>`;
  const empty = { needs_you: 'Nothing needs you right now.', waiting: 'Nothing waiting on anyone.', closed: 'No finished cases yet.' }[tab];
  return `${seg}${items.length ? items.map((c) => caseRow(c, { selected: c.id === selectedId, draft: draftFor(c.id) })).join('') : `<p class="soft small" style="padding:6px 4px">${empty}</p>`}`;
}

export function homePage(s, cases, gotBack, { tab = 'needs_you', shell, draftFor } = {}) {
  if (!cases.length) {
    return page('Cases', `<h1>Cases</h1>
<div class="card empty"><div class="big">${icon('inbox')}</div><h2 style="justify-content:center">Nothing here yet</h2>
<p class="soft">Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.</p>
<a class="btn or wide" href="/new">${icon('plus')}Start a case</a></div>`, { shell, solo: true });
  }
  const n = (st) => cases.filter((c) => c.status === st).length;
  const first = cases.find((c) => c.status === 'needs_you');
  const nextCard = tab === 'needs_you' && first
    ? `<a class="card ink" href="/cases/${first.id}" style="display:block;text-decoration:none;margin-top:12px"><div class="lbl">Next for you</div><div style="font-weight:600">${esc(nextLine(first, draftFor(first.id)))}</div><div class="small" style="color:#bdb9b1">${esc(first.title)}</div></a>` : '';
  const back = tab === 'closed' && gotBack.length
    ? `<div class="card"><div class="lbl">What you've got back</div><p style="margin:0;font-size:24px;font-weight:700;letter-spacing:-.03em">${gotBack.map((g) => esc(money(g.total, g.currency))).join(' + ')}</p></div>` : '';
  return page('Cases', `<h1>Cases</h1>
<div class="strip"><div><b>${n('needs_you')}</b><span>Needs you</span></div><div><b>${n('waiting')}</b><span>Waiting</span></div><div><b>${n('closed')}</b><span>Resolved</span></div></div>
${caseList(cases, { tab, draftFor })}${nextCard}${back}`, { shell, solo: true });
}

export function newCasePage(s, { sentence = '', error = '', shell } = {}) {
  return page('New case', `<a class="back" href="/">${icon('chevron-left')}Cases</a>
<h1>What are you waiting on?</h1>
${error ? `<p class="note">${esc(error)}</p>` : ''}
<form method="post" action="/cases" enctype="multipart/form-data" data-wait="Saving.">${csrfField(s)}
<label for="sentence" class="soft small" style="font-weight:500">In your own words</label>
<textarea id="sentence" name="sentence" rows="5" required maxlength="2000" placeholder="I cancelled my subscription three months ago, but they are still charging me.">${esc(sentence)}</textarea>
<label class="file">${icon('paperclip')}<span>Add proof</span><input id="proof" name="proof" type="file" multiple accept="image/*,application/pdf,.txt,.eml,.doc,.docx"></label>
<button class="wide" type="submit">Continue</button>
</form>`, { shell, solo: true });
}

function detailsForm(s, c, deadlines, errors = [], needName = false) {
  const opt = CATEGORIES.map((k) => `<option value="${k}"${c.category === k ? ' selected' : ''}>${CATEGORY_LABEL[k]}</option>`).join('');
  const rows = [...deadlines.map((d) => ({ label: d.label, date: d.due_at.slice(0, 10) })), { label: '', date: '' }]
    .map((d, i) => `<div class="pair"><input name="deadline_label_${i}" placeholder="What happened" value="${esc(d.label)}" aria-label="What happened">
<input name="deadline_date_${i}" type="date" value="${esc(d.date)}" aria-label="Date"></div>`).join('');
  return `<form class="card" method="post" action="/cases/${c.id}/details">${csrfField(s)}
<h2>${c.details_confirmed ? 'Edit the details' : 'Check the details'}</h2>
${errors.map((e) => `<p class="note">${esc(e)}</p>`).join('')}
${needName ? '<label for="your_name">Your name</label><input id="your_name" name="your_name" required maxlength="80" autocomplete="name" placeholder="Used to sign your emails">' : ''}
<label for="title">Title</label><input id="title" name="title" required maxlength="80" value="${esc(c.title)}">
<div class="pair"><div><label for="other_party">Who</label><input id="other_party" name="other_party" maxlength="120" value="${esc(c.other_party)}"></div>
<div><label for="category">Type</label><select id="category" name="category">${opt}</select></div></div>
<label for="other_party_email">Their email</label><input id="other_party_email" name="other_party_email" type="email" value="${esc(c.other_party_email)}">
<label for="what_is_owed">What you are waiting for</label><input id="what_is_owed" name="what_is_owed" maxlength="200" value="${esc(c.what_is_owed)}">
<div class="pair"><div><label for="amount">Amount</label><input id="amount" name="amount" inputmode="decimal" value="${c.amount ?? ''}"></div>
<div><label for="currency">Currency</label><input id="currency" name="currency" maxlength="3" placeholder="e.g. USD" value="${esc(c.currency ?? '')}"></div></div>
<label for="follow_up_days">Follow up after (days)</label><input id="follow_up_days" name="follow_up_days" inputmode="numeric" maxlength="2" value="${esc(c.follow_up_days ?? 7)}">
<label>Dates</label>${rows}
<button class="wide" type="submit">${c.details_confirmed ? 'Save' : 'These are right'}</button>
</form>`;
}

function draftCard(s, c, d, hasAnyDraft, editing) {
  if (!d) {
    if (!c.details_confirmed || c.status === 'closed' || hasAnyDraft) return '';
    return `<div class="card"><p class="soft">The first email isn't ready yet.</p>
<form method="post" action="/cases/${c.id}/draft">${csrfField(s)}<button class="wide" type="submit">Write the email</button></form></div>`;
  }
  const canSend = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.other_party_email || '');
  if (d.status === 'approved') {
    return `<div class="card mail">${d.error ? `<p class="note">${esc(d.error)}</p>` : ''}<div class="h">To ${esc(d.to_addr)}</div><p><b>${esc(d.subject)}</b></p><pre>${esc(d.body)}</pre>
<form method="post" action="/drafts/${d.id}/retry" style="margin-top:12px">${csrfField(s)}<button class="wide" type="submit">${icon('refresh-cw')}Try sending again</button></form></div>`;
  }
  if (editing) {
    return `<form class="card" method="post" action="/drafts/${d.id}/edit">${csrfField(s)}
<label for="subject">Subject</label><input id="subject" name="subject" maxlength="150" value="${esc(d.subject)}">
<label for="body">Email</label><textarea id="body" name="body" rows="14">${esc(d.body)}</textarea>
<div class="row2"><a class="btn ghost" href="/cases/${c.id}">Cancel</a><button type="submit">Save</button></div></form>`;
  }
  return `<div class="card mail">${d.error ? `<p class="note">${esc(d.error)}</p>` : ''}
<div class="h">To ${canSend ? esc(c.other_party || c.other_party_email) : 'no address yet'} · from Followthrough</div>
<p><b>${esc(d.subject)}</b></p><pre>${esc(d.body)}</pre></div>
${canSend
    ? `<form method="post" action="/drafts/${d.id}/approve" data-wait="Sending.">${csrfField(s)}<button class="or wide" type="submit">${icon('send')}Approve and send</button></form>`
    : `<p class="note">Add their email address to send this. <a href="/cases/${c.id}?tab=details">Add it</a></p>`}
<div class="row2" style="margin-top:8px"><a class="btn ghost" href="/cases/${c.id}?edit=1">${icon('pencil')}Edit</a>
<form method="post" action="/drafts/${d.id}/reject" style="display:flex">${csrfField(s)}<button class="ghost wide" type="submit">Drop</button></form></div>`;
}

// The latest reply, explained: what they said and the next step.
function replyCard(s, c, latest, draft) {
  if (!latest || latest.direction !== 'in') return '';
  if (latest.held) {
    return `<div class="card"><div class="lbl">New reply</div><p class="note" style="margin:0">A reply from ${esc(c.other_party || 'them')} is held for a safety check. Followthrough won't read or answer it on its own.</p></div>`;
  }
  const write = !draft && c.status !== 'closed'
    ? `<form method="post" action="/cases/${c.id}/draft" style="margin-top:12px">${csrfField(s)}<button class="${latest.needs_reply ? 'or ' : 'ghost '}wide" type="submit">Write a reply</button></form>` : '';
  return `<div class="card"><div class="lbl">What they said</div>
<p class="said">${latest.explanation ? esc(latest.explanation) : 'Reading their reply…'}</p>
${latest.next_step ? `<div class="lbl">Next step</div><p style="margin:0">${esc(latest.next_step)}</p>` : ''}${write}
<details style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><summary class="small">Their full reply</summary><pre class="mail" style="margin-top:8px">${esc(latest.text)}</pre></details></div>`;
}

function waitingCard(s, c) {
  if (c.status !== 'waiting' || !c.last_sent_at) return '';
  const follow = addDays(c.last_sent_at, c.follow_up_days);
  return `<div class="card"><div class="lbl">Waiting on them</div>
<div class="k"><span>Sent</span><b>${esc(fmtDate(c.last_sent_at))}</b></div>
<div class="k"><span>Follow-up</span><b>${esc(fmtDate(follow))}</b></div>
<div class="row2" style="margin-top:10px"><form method="post" action="/cases/${c.id}/check" style="display:flex">${csrfField(s)}<button class="ghost wide" type="submit">${icon('refresh-cw')}Check for a reply</button></form>
<form method="post" action="/cases/${c.id}/draft" style="display:flex">${csrfField(s)}<button class="ghost wide" type="submit">Follow up now</button></form></div></div>`;
}

export function casePage(s, c, { deadlines, evidence, events, errors = [], editing = false, needName = false, draft = null, hasAnyDraft = false, sent = [], tab = 'now', list = '', shell, checked = false, closeErrors = [] }) {
  const stage = c.status === 'closed' ? 5 : sent.some((m) => m.direction === 'in') ? 3 : sent.length ? 2 : 1;
  const prog = `<div class="prog">${[1, 2, 3, 4, 5].map((i) => `<i class="${i < stage ? 'on' : i === stage ? 'now' : ''}"></i>`).join('')}</div>
<div class="plab"><span>Told</span><span>Sent</span><span>Reply</span><span>Next</span><span>Outcome</span></div>`;
  const t = errors.length || (editing && !draft) ? 'details' : tab === 'close' && c.status === 'closed' ? 'now' : tab;
  const tabs = `<div class="tabs">${[['now', 'Now'], ['emails', 'Emails', sent.length], ['proof', 'Proof', evidence.length], ['details', 'Details']]
    .map(([k, l, n]) => `<a class="${k === t ? 'on' : ''}" href="/cases/${c.id}${k === 'now' ? '' : `?tab=${k}`}">${l}${n ? `<em>${n}</em>` : ''}</a>`).join('')}</div>`;

  let body = '';
  if (t === 'now') {
    const busy = c.working
      ? `<div class="card busy"><span class="spin" role="status" aria-label="Working"></span><div><b>${c.working === 'reading' ? 'Reading what you wrote' : 'Writing the email'}</b><div class="soft small">A few seconds. This page updates by itself.</div></div></div>` : '';
    const retry = !c.working && c.work_error
      ? `<div class="card"><p class="note">${esc(c.work_error)}</p><form method="post" action="/cases/${c.id}/${c.details_confirmed ? 'draft' : 'read'}">${csrfField(s)}<button class="wide" type="submit">${icon('refresh-cw')}Try again</button></form></div>` : '';
    const latest = sent[sent.length - 1];
    const reply = c.working ? '' : replyCard(s, c, latest, draft);
    const outcome = c.status === 'closed'
      ? `<div class="card"><div class="lbl">Outcome</div><p class="said">${esc(c.outcome || 'Done')}</p>${c.amount_received ? `<div class="k"><span>You got back</span><b>${esc(money(c.amount_received, c.currency))}</b></div>` : ''}
<form method="post" action="/cases/${c.id}/reopen" style="margin-top:10px">${csrfField(s)}<button class="ghost wide" type="submit">Reopen</button></form></div>` : '';
    const action = c.status === 'closed' ? outcome : c.working ? '' : (!c.details_confirmed ? detailsForm(s, c, deadlines, [], needName) : draftCard(s, c, draft, hasAnyDraft, editing) || (reply ? '' : waitingCard(s, c)));
    const today = new Date().toISOString().slice(0, 10);
    const nextDate = deadlines.filter((d) => d.confirmed && d.due_at.slice(0, 10) >= today).sort((a, b) => a.due_at.localeCompare(b.due_at))[0];
    const recent = events.slice(0, 4).map((e) => `<p><span class="when">${esc(fmtDate(e.at, false))}</span><span>${esc(e.detail)}</span></p>`).join('');
    const checking = checked ? '<p class="note" style="background:var(--wait-bg);color:var(--wait)">Checking for new mail. This page updates in a moment.</p>' : '';
    body = `${checking}${busy}${retry}${reply}${action}
${nextDate ? `<div class="card"><div class="k"><span>${esc(nextDate.label)}</span><b>${esc(fmtDate(nextDate.due_at))}</b></div></div>` : ''}
<div class="acts" style="margin-top:14px">${recent}</div>`;
  } else if (t === 'close') {
    const pick = [['got', 'I got it'], ['part', 'I got part of it'], ['none', 'It ended without it']]
      .map(([k, l], i) => `<label class="pick"><input type="radio" name="result" value="${k}"${i === 0 ? ' checked' : ''}><span>${l}</span></label>`).join('');
    body = `<form class="card" method="post" action="/cases/${c.id}/close">${csrfField(s)}
${closeErrors.map((e) => `<p class="note">${esc(e)}</p>`).join('')}
<label>How did it end?</label><div class="picks">${pick}</div>
<div class="pair"><div><label for="amount_received">Got back <span class="soft" style="font-weight:400">(optional)</span></label><input id="amount_received" name="amount_received" inputmode="decimal" value="${c.amount ?? ''}"></div>
<div><label for="currency_received">Currency</label><input id="currency_received" name="currency_received" maxlength="3" placeholder="USD" value="${esc(c.currency ?? '')}"></div></div>
<label for="note">Note <span class="soft" style="font-weight:400">(optional)</span></label><input id="note" name="note" maxlength="200">
<button class="wide" type="submit">${icon('flag')}Close the case</button></form>`;
  } else if (t === 'emails') {
    body = sent.length
      ? `<div class="card">${sent.map((m) => `<details><summary>${m.direction === 'out' ? 'You' : esc(c.other_party || 'Them')} · <span class="mono">${esc(fmtDate(m.at))}</span><div class="soft small" style="font-weight:500">${esc(m.subject)}</div></summary><pre class="mail" style="margin-top:8px">${esc(m.text)}</pre></details>`).join('')}</div>`
      : '<p class="soft small">No emails yet.</p>';
  } else if (t === 'proof') {
    body = `<div class="card">${evidence.length ? evidence.map((e) => `<div class="k"><a href="/cases/${c.id}/proof/${e.id}">${icon('file-text')} ${esc(e.name)}</a><span class="mono">${e.box_file_id ? 'In your Box' : esc(fmtDate(e.added_at, false))}</span></div>`).join('') : '<p class="soft small" style="margin:0">No proof yet.</p>'}</div>
<form method="post" action="/cases/${c.id}/evidence" enctype="multipart/form-data">${csrfField(s)}
<label class="file">${icon('paperclip')}<span>Choose files</span><input name="proof" type="file" multiple accept="image/*,application/pdf,.txt,.eml,.doc,.docx"></label>
<button class="ghost wide" type="submit">${icon('plus')}Add proof</button></form>`;
  } else {
    const facts = [['Who', c.other_party], ['Their email', c.other_party_email], ['Type', CATEGORY_LABEL[c.category]], ['What you are waiting for', c.what_is_owed], ['Amount', money(c.amount, c.currency)], ['Follow up after', `${c.follow_up_days} days`]]
      .filter(([, v]) => v).map(([k, v]) => `<div class="k"><span>${k}</span><b>${esc(v)}</b></div>`).join('');
    const dates = deadlines.map((d) => `<div class="k"><span>${esc(d.label)}</span><b>${esc(fmtDate(d.due_at))}</b></div>`).join('');
    body = (errors.length || editing || !c.details_confirmed)
      ? detailsForm(s, c, deadlines, errors, needName)
      : `<div class="card">${facts}${dates}</div><div class="card"><div class="lbl">In your words</div><p style="margin:0">${esc(c.description)}</p></div>
<a class="btn ghost wide" href="/cases/${c.id}?tab=details&edit=1">${icon('pencil')}Edit the details</a>
${c.status === 'closed' ? '' : `<a class="btn ghost wide" style="margin-top:8px" href="/cases/${c.id}?tab=close">${icon('flag')}Close the case</a>`}
<details style="margin-top:18px"><summary class="small soft">Delete this case</summary>
<form method="post" action="/cases/${c.id}/delete" style="margin-top:10px">${csrfField(s)}<input type="hidden" name="confirm" value="yes">
<p class="soft small">This removes the case, its emails and proof from Followthrough for good.</p><button class="wide" style="background:#b42318" type="submit">${icon('trash-2')}Delete for good</button></form></details>`;
  }

  const head = `<a class="back" href="/">${icon('chevron-left')}Cases</a>
<h1 style="margin-top:8px">${esc(c.title)}</h1>
<span class="chip ${c.status}"><i class="dot"></i>${esc(c.status === 'needs_you' ? nextLine(c, draft) : STATUS[c.status])}</span>
${prog}${tabs}`;
  const main = `${head}${body}`;
  return page(c.title, list ? `<div class="split"><div class="pane-list"><h1 style="font-size:26px">Cases</h1>${list}</div><div>${main}</div></div>` : main,
    { shell, refresh: c.working ? 2 : checked ? `4;url=/cases/${c.id}` : 0 });
}

export function settingsPage(s, user, { shell, saved = false } = {}) {
  return page('You', `<h1>You</h1>
${saved ? '<p class="note" style="background:var(--done-bg);color:var(--done)">Saved.</p>' : ''}
<form class="card" method="post" action="/settings">${csrfField(s)}
<label for="name">Your name</label><input id="name" name="name" maxlength="80" value="${esc(user.name)}" placeholder="Used to sign your emails">
<label>Email</label><p class="soft" style="margin:4px 0 14px">${esc(user.email)}</p>
<button class="wide" type="submit">Save</button></form>
<form method="post" action="/signout">${csrfField(s)}<button class="ghost wide" type="submit">${icon('log-out')}Sign out</button></form>`, { shell, solo: true });
}
