import { page, esc } from './layout.js';
import { icon } from './icons.js';
import { TRY_EXAMPLES } from './trymode.js';
import { flow } from './flow.js';

const ONE_LINER = "Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.";
const NAMES = { agentmail: 'AgentMail', openrouter: 'OpenRouter', openai: 'OpenAI', box: 'Box', slack_bot: 'Slack', custom_api: 'NEAR AI' };
const JOBS = { agentmail: 'email', openrouter: 'writing', openai: 'writing', box: 'proof files', slack_bot: 'notices', custom_api: 'writing' };

export function connectorLine(providers) {
  const live = providers.filter((p) => NAMES[p]);
  if (!live.length) return '';
  return `<div class="conns">${live.map((p) => `<span><i class="live"></i>${NAMES[p]} <em>${JOBS[p]}</em></span>`).join('')}</div>`;
}

export function landingPage({ stats, providers }) {
  const chip = (ic, v, label) => `<span>${icon(ic)}<b>${Number(v) || 0}</b>${label}</span>`;
  return page('Followthrough', `<p class="hero-t">Tell Followthrough what you're owed or still waiting on.</p>
<p class="lead">Attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.</p>
${flow()}
<div class="row2" style="margin:0 0 16px"><a class="btn or" href="/try">Try it now</a><a class="btn ghost" href="/signin">Sign in</a></div>
<div class="chips2">${chip('inbox', stats.cases, 'cases')}${chip('send', stats.sent, 'emails sent')}${chip('message-square-reply', stats.replies, 'replies explained')}${chip('refresh-cw', stats.followups, 'follow-ups')}</div>
${connectorLine(providers)}`, { publicNav: true });
}

const card = (inner) => `<div class="card">${inner}</div>`;

export const OWED = [['refund', 'A refund'], ['payment', 'A payment'], ['deposit', 'A deposit'], ['delivery', 'A delivery'], ['decision', 'A reply or decision'], ['other', 'Something else']];

export function tryStartPage({ formToken, v = {}, error = '' }) {
  const hidden = `<input type="hidden" name="csrf" value="${esc(formToken)}">`;
  const owed = OWED.map(([k, l]) => `<label class="pick"><input type="radio" name="owed" value="${k}"${(v.owed || 'refund') === k ? ' checked' : ''}><span>${l}</span></label>`).join('');
  return page('Try it', `<a class="back" href="/">${icon('chevron-left')}Followthrough</a>
<h1>Try it now</h1>
<p class="soft" style="margin-top:-6px">See the email Followthrough writes for you, and how it reads their reply. Nothing is sent.</p>
${error ? `<p class="note">${esc(error)}</p>` : ''}
<form class="card" method="post" action="/try" data-wait="Starting.">${hidden}
<label for="who">Who are you waiting on?</label><input id="who" name="who" maxlength="80" required placeholder="A company or a person" value="${esc(v.who)}">
<label for="their_email">Their email <span class="soft" style="font-weight:400">(optional)</span></label><input id="their_email" name="their_email" type="email" maxlength="120" placeholder="Nothing is sent" value="${esc(v.their_email)}">
<label>What are you waiting for?</label><div class="picks">${owed}</div>
<label for="amount">Amount <span class="soft" style="font-weight:400">(optional)</span></label><input id="amount" name="amount" maxlength="20" placeholder="e.g. 49.99 USD" value="${esc(v.amount)}">
<label for="happened">What happened?</label><textarea id="happened" name="happened" required maxlength="800" rows="3" style="min-height:90px" placeholder="e.g. I cancelled in August but they still charge me every month.">${esc(v.happened)}</textarea>
<input name="name" maxlength="60" placeholder="Your first name, to sign the email (optional)" value="${esc(v.name)}">
<button class="or wide" type="submit">Show me the email</button></form>
<form method="post" action="/try">${hidden}<div class="lbl" style="margin:18px 0 8px">Or try an example</div>
<div class="chips">${TRY_EXAMPLES.map((e) => `<button class="chip-btn" type="submit" name="example" value="${esc(e)}">${esc(e)}</button>`).join('')}</div></form>`, { publicNav: true });
}

export function tryRunPage({ run, formToken, token }) {
  const details = run.details ? JSON.parse(run.details) : null;
  const draft = run.draft ? JSON.parse(run.draft) : null;
  const ex = run.explanation ? JSON.parse(run.explanation) : null;
  const hidden = `<input type="hidden" name="csrf" value="${esc(formToken)}">`;
  const busy = (t) => `<div class="card busy"><span class="spin" role="status" aria-label="Working"></span><div><b>${t}</b><div class="soft small">A few seconds. This page updates by itself.</div></div></div>`;
  const facts = details ? [['Who', details.other_party], ['Their email', details.other_party_email], ['What you are waiting for', details.what_is_owed],
    ['Amount', details.amount === null ? '' : `${details.amount}${details.currency ? ` ${details.currency}` : ''}`], ...details.dates.map((d) => [d.label, d.date])]
    .filter(([, v]) => v).map(([k, v]) => `<div class="k"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('') : '';
  const prog = `<div class="prog">${[1, 2, 3].map((i) => `<i class="${(i === 1 && details) || (i === 2 && draft) || (i === 3 && ex) ? 'on' : ''}"></i>`).join('')}</div>
<div class="plab"><span>Read</span><span>Email</span><span>Reply explained</span></div>`;
  const body = `<a class="back" href="/try">${icon('chevron-left')}Try another</a>
<h1>${details ? esc(details.title) : 'Reading what you wrote'}</h1>${prog}
${card(`<div class="lbl">You wrote</div><p style="margin:0">${esc(run.sentence)}</p>`)}
${run.error ? `<p class="note">${esc(run.error)}</p>` : ''}
${run.working === 'reading' ? busy('Reading what you wrote') : ''}
${details ? card(`<div class="lbl">What Followthrough understood</div>${facts || '<p class="soft small" style="margin:0">Nothing more than what you wrote.</p>'}`) : ''}
${run.working === 'writing' ? busy('Writing the email') : ''}
${draft ? `<div class="card mail"><div class="lbl">The email it would send, only after your approval</div><div class="h">To ${esc(details.other_party || 'them')}${details.other_party_email ? ` · ${esc(details.other_party_email)}` : ''} · from Followthrough</div><p><b>${esc(draft.subject)}</b></p><pre>${esc(draft.body)}</pre></div>` : ''}
${draft && !run.working && !ex ? `<form class="card" method="post" action="/try/${esc(token)}/reply" data-wait="Reading the reply.">${hidden}
<div class="lbl">Now paste a reply you got</div><textarea name="reply" required maxlength="4000" placeholder="Paste what they wrote back. Followthrough explains it and suggests the next step."></textarea>
<button class="wide" type="submit">Explain this reply</button></form>` : ''}
${run.working === 'explaining' ? busy('Reading their reply') : ''}
${ex ? card(`<div class="lbl">What they said</div><p class="said">${esc(ex.said)}</p>${ex.next_step ? `<div class="lbl">Next step</div><p style="margin:0">${esc(ex.next_step)}</p>` : ''}`) : ''}
${draft ? `<div class="card ink"><div style="font-weight:600;margin-bottom:10px">Ready to send it for real?</div><a class="btn or wide" href="/signin">Create your account</a></div>` : ''}`;
  return page('Try it', body, { publicNav: true, refresh: run.working ? 2 : 0 });
}
