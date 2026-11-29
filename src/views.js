import { page, esc } from './layout.js';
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

export const navFor = (s) => `<form method="post" action="/signout"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><button class="quiet" type="submit">Sign out</button></form>`;
const csrfField = (s) => `<input type="hidden" name="csrf" value="${esc(s.csrf)}">`;

function caseRow(c) {
  const owed = [c.what_is_owed, money(c.amount, c.currency)].filter(Boolean).join(' · ');
  return `<a class="row" href="/cases/${c.id}"><strong>${esc(c.title)}</strong>
    <span class="soft">${esc(c.other_party || 'Who owes it not set')}${owed ? ` · ${esc(owed)}` : ''}</span></a>`;
}

export function homePage(s, cases, gotBack) {
  const groups = ['needs_you', 'waiting', 'closed'].map((st) => {
    const items = cases.filter((c) => c.status === st);
    return `<div class="card"><h2>${STATUS[st]}</h2>${items.length ? items.map(caseRow).join('') : '<p class="soft">Nothing here.</p>'}</div>`;
  }).join('');
  const back = gotBack.length
    ? gotBack.map((g) => esc(money(g.total, g.currency))).join(', ')
    : 'Nothing recorded yet.';
  const body = `<h1>Your cases</h1>
<p><a class="btn" href="/new">Start a new case</a></p>
${cases.length ? '' : `<div class="card"><p>Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.</p></div>`}
${groups}
<div class="card"><h2>What you've got back</h2><p>${back}</p></div>`;
  return page('Home', body, { nav: navFor(s) });
}

export function newCasePage(s, { sentence = '', error = '' } = {}) {
  return page('New case', `<h1>What are you waiting on?</h1>
${error ? `<p class="note">${esc(error)}</p>` : ''}
<form class="card" method="post" action="/cases" enctype="multipart/form-data" data-wait="Reading what you wrote. This can take up to half a minute.">${csrfField(s)}
<label for="sentence">Describe it in a sentence or two</label>
<textarea id="sentence" name="sentence" rows="4" required maxlength="2000" placeholder="For example: I cancelled my subscription three months ago, but they are still charging me.">${esc(sentence)}</textarea>
<label for="proof">Attach your proof (optional)</label>
<p class="soft">Receipts, screenshots, cancellation emails. Up to 5 files, 10 MB each.</p>
<input id="proof" name="proof" type="file" multiple accept="image/*,application/pdf,.txt,.eml,.doc,.docx">
<button type="submit">Continue</button>
</form>`, { nav: navFor(s) });
}

function detailsForm(s, c, deadlines, errors = []) {
  const opt = CATEGORIES.map((k) => `<option value="${k}"${c.category === k ? ' selected' : ''}>${CATEGORY_LABEL[k]}</option>`).join('');
  const rows = [...deadlines.map((d) => ({ label: d.label, date: d.due_at.slice(0, 10) })), { label: '', date: '' }, { label: '', date: '' }]
    .map((d, i) => `<div class="pair"><input name="deadline_label_${i}" placeholder="What the date is" value="${esc(d.label)}" aria-label="What the date is">
      <input name="deadline_date_${i}" type="date" value="${esc(d.date)}" aria-label="Date"></div>`).join('');
  return `<form class="card" method="post" action="/cases/${c.id}/details">${csrfField(s)}
<h2>${c.details_confirmed ? 'Edit the details' : 'Check the details'}</h2>
${c.details_confirmed ? '' : '<p class="soft">Followthrough read these from what you wrote. Correct anything that is wrong.</p>'}
${errors.map((e) => `<p class="note">${esc(e)}</p>`).join('')}
<label for="title">Title</label><input id="title" name="title" required maxlength="80" value="${esc(c.title)}">
<label for="other_party">Who owes it</label><input id="other_party" name="other_party" maxlength="120" value="${esc(c.other_party)}">
<label for="other_party_email">Their email address</label><input id="other_party_email" name="other_party_email" type="email" value="${esc(c.other_party_email)}">
<label for="category">Category</label><select id="category" name="category">${opt}</select>
<label for="what_is_owed">What they owe you</label><input id="what_is_owed" name="what_is_owed" maxlength="200" value="${esc(c.what_is_owed)}">
<div class="pair"><div><label for="amount">Amount</label><input id="amount" name="amount" inputmode="decimal" value="${c.amount ?? ''}"></div>
<div><label for="currency">Currency</label><input id="currency" name="currency" maxlength="3" placeholder="GBP" value="${esc(c.currency ?? '')}"></div></div>
<h2>Important dates</h2>
<p class="soft">Add the dates that matter, such as when you paid, cancelled or were promised something, and any deadline you know of.</p>
${rows}
<button type="submit">${c.details_confirmed ? 'Save' : 'These are right'}</button>
</form>`;
}

export function casePage(s, c, { deadlines, evidence, events, errors = [], editing = false }) {
  const facts = [
    ['Who owes it', c.other_party], ['Their email', c.other_party_email], ['Category', CATEGORY_LABEL[c.category]],
    ['What they owe you', c.what_is_owed], ['Amount', money(c.amount, c.currency)],
  ].filter(([, v]) => v).map(([k, v]) => `<p><span class="soft">${k}:</span> ${esc(v)}</p>`).join('');
  const showForm = !c.details_confirmed || editing || errors.length;
  const dates = deadlines.length
    ? deadlines.map((d) => `<p>${esc(fmtDate(d.due_at))}: ${esc(d.label)}${d.confirmed ? '' : ' <span class="soft">(not confirmed yet)</span>'}</p>`).join('')
    : '<p class="soft">No dates yet.</p>';
  const proof = evidence.length
    ? evidence.map((e) => `<p><a href="/cases/${c.id}/proof/${e.id}">${esc(e.name)}</a></p>`).join('')
    : '<p class="soft">No proof attached yet.</p>';
  const timeline = events.map((e) => `<p><span class="soft">${esc(fmtDate(e.at))}</span> ${esc(e.detail)}</p>`).join('');
  return page(c.title, `<p><a href="/">← Your cases</a></p>
<h1>${esc(c.title)}</h1>
<p class="tag">${STATUS[c.status]}</p>
<div class="card"><h2>In your words</h2><p>${esc(c.description)}</p></div>
${showForm ? detailsForm(s, c, deadlines, errors) : `<div class="card"><h2>Details</h2>${facts}<p><a href="/cases/${c.id}?edit=1">Edit the details</a></p></div>
<div class="card"><h2>Important dates</h2>${dates}</div>`}
<div class="card"><h2>Proof</h2>${proof}
<form method="post" action="/cases/${c.id}/evidence" enctype="multipart/form-data">${csrfField(s)}
<label for="more">Add proof</label><input id="more" name="proof" type="file" multiple accept="image/*,application/pdf,.txt,.eml,.doc,.docx">
<button type="submit">Add</button></form></div>
<div class="card"><h2>What has happened</h2>${timeline}</div>`, { nav: navFor(s) });
}
