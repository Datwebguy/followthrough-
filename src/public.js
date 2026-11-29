import { page, esc } from './layout.js';
import { icon } from './icons.js';
import { TRY_EXAMPLES } from './trymode.js';

const ONE_LINER = "Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.";
const NAMES = { agentmail: 'AgentMail', openrouter: 'OpenRouter', openai: 'OpenAI', box: 'Box', slack_bot: 'Slack' };
const JOBS = { agentmail: 'email', openrouter: 'writing', openai: 'writing', box: 'proof files', slack_bot: 'notices' };

export function connectorLine(providers) {
  const live = providers.filter((p) => NAMES[p]);
  if (!live.length) return '';
  return `<div class="conns">${live.map((p) => `<span><i class="live"></i>${NAMES[p]} <em>${JOBS[p]}</em></span>`).join('')}</div>`;
}

export function landingPage({ stats, providers, formToken }) {
  const n = (v) => `<b>${Number(v) || 0}</b>`;
  return page('Followthrough', `<p class="hero-t">Tell Followthrough what you're owed or still waiting on.</p>
<p class="lead">Attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.</p>
<div class="row2" style="margin:0 0 16px"><a class="btn or" href="/try">${icon('arrow-right')}Try it now</a><a class="btn ghost" href="/signin">Sign in</a></div>
<p class="mono" style="margin:-6px 0 18px">No account needed to try. Nothing is sent.</p>
<div class="strip four"><div>${n(stats.cases)}<span>Cases started</span></div><div>${n(stats.sent)}<span>Emails sent</span></div><div>${n(stats.replies)}<span>Replies explained</span></div><div>${n(stats.followups)}<span>Follow-ups</span></div></div>
<div class="steps"><div class="step"><b>01</b>Tell Followthrough what you're waiting on.</div><div class="step"><b>02</b>You approve the email.</div>
<div class="step"><b>03</b>Followthrough reads the response, explains what they said and recommends the next step.</div><div class="step"><b>04</b>You get an outcome.</div></div>
${connectorLine(providers)}`, { publicNav: true });
}

const card = (inner) => `<div class="card">${inner}</div>`;

export function tryStartPage({ formToken, sentence = '', name = '', error = '' }) {
  const hidden = `<input type="hidden" name="csrf" value="${esc(formToken)}">`;
  return page('Try it', `<a class="back" href="/">${icon('chevron-left')}Followthrough</a>
<h1>Try it now</h1>
<p class="soft" style="margin-top:-6px">No account. Nothing is sent. Deleted after a day.</p>
${error ? `<p class="note">${esc(error)}</p>` : ''}
<form method="post" action="/try" data-wait="Starting.">${hidden}
<textarea name="sentence" required maxlength="1000" placeholder="What are you owed or still waiting on?">${esc(sentence)}</textarea>
<div class="chips">${TRY_EXAMPLES.map((e) => `<button class="chip-btn" type="submit" formnovalidate name="example" value="${esc(e)}">${esc(e)}</button>`).join('')}</div>
<input name="name" maxlength="60" placeholder="Your first name (optional)" value="${esc(name)}">
<button class="wide" type="submit">Show me</button></form>`, { publicNav: true });
}

export function tryRunPage({ run, formToken, token }) {
  const details = run.details ? JSON.parse(run.details) : null;
  const draft = run.draft ? JSON.parse(run.draft) : null;
  const ex = run.explanation ? JSON.parse(run.explanation) : null;
  const hidden = `<input type="hidden" name="csrf" value="${esc(formToken)}">`;
  const busy = (t) => `<div class="card busy"><span class="spin" role="status" aria-label="Working"></span><div><b>${t}</b><div class="soft small">A few seconds. This page updates by itself.</div></div></div>`;
  const facts = details ? [['Who', details.other_party], ['Their email', details.other_party_email], ['What they owe you', details.what_is_owed],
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
${draft ? `<div class="card mail"><div class="lbl">The email it would send, after your approval</div><div class="h">To ${esc(details.other_party || 'them')} · from Followthrough</div><p><b>${esc(draft.subject)}</b></p><pre>${esc(draft.body)}</pre></div>` : ''}
${draft && !run.working && !ex ? `<form class="card" method="post" action="/try/${esc(token)}/reply" data-wait="Reading the reply.">${hidden}
<div class="lbl">Now paste a reply you got</div><textarea name="reply" required maxlength="4000" placeholder="Paste what they wrote back. Followthrough explains it and suggests the next step."></textarea>
<button class="wide" type="submit">Explain this reply</button></form>` : ''}
${run.working === 'explaining' ? busy('Reading their reply') : ''}
${ex ? card(`<div class="lbl">What they said</div><p class="said">${esc(ex.said)}</p>${ex.next_step ? `<div class="lbl">Next step</div><p style="margin:0">${esc(ex.next_step)}</p>` : ''}`) : ''}
${draft ? `<div class="card ink"><div style="font-weight:600;margin-bottom:10px">Ready to send it for real?</div><a class="btn or wide" href="/signin">Create your account</a></div>` : ''}`;
  return page('Try it', body, { publicNav: true, refresh: run.working ? 2 : 0 });
}
