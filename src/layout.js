// Server-rendered page shell. Phone first, light, plain words.
import { logo, mark } from './brand.js';
import { icon } from './icons.js';
import { FLOW_CSS } from './flow.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const css = `
@font-face{font-family:"Geist";src:url(/assets/fonts/geist.woff2) format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:"Geist Mono";src:url(/assets/fonts/geist-mono.woff2) format("woff2");font-weight:100 900;font-display:swap}
:root{--paper:#f6f4ef;--card:#fffdf9;--ink:#0a0a0a;--soft:#6b6862;--faint:#a09c94;--line:#e6e2d9;--line-2:#d8d3c8;
--accent:#ff5a1f;--accent-2:#e94a10;--accent-bg:#fff0e8;--wait:#3f3f3f;--wait-bg:#ecebe6;--done:#167a3e;--done-bg:#e5f3ea;
--mono:"Geist Mono",ui-monospace,monospace;--sans:"Geist",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
--shadow:0 1px 0 rgba(0,0,0,.03),0 12px 30px -22px rgba(0,0,0,.28)}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;background:var(--paper)}
body{margin:0;min-height:100vh;color:var(--ink);font:15.5px/1.5 var(--sans);-webkit-font-smoothing:antialiased;
background:radial-gradient(520px 320px at 100% 0%,rgba(255,90,31,.12),transparent 70%),radial-gradient(#dcd7cc 1px,transparent 1.2px) 0 0/18px 18px,var(--paper);background-attachment:fixed}
a{color:inherit}
.i{width:18px;height:18px;flex:none;vertical-align:-3px}
.logo{display:inline-flex;align-items:center;gap:9px;text-decoration:none;color:var(--ink)}
.logo svg{border-radius:8px}
.wm{font-weight:650;font-size:18px;letter-spacing:-.035em}
.top{position:sticky;top:0;z-index:10;display:flex;justify-content:space-between;align-items:center;padding:12px 18px;background:rgba(246,244,239,.86);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.av{width:34px;height:34px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font-size:12px;font-weight:700;text-decoration:none}
main{max-width:640px;margin:0 auto;padding:6px 18px 120px}
main>*{animation:rise .35s cubic-bezier(.2,.7,.2,1) both}
@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
h1{font-size:30px;line-height:1.08;letter-spacing:-.04em;font-weight:700;margin:8px 0 14px}
h2{font-size:15px;font-weight:650;margin:0 0 10px;display:flex;align-items:center;gap:8px}
p{margin:0 0 10px}
.soft{color:var(--soft)}.small{font-size:14px}.mono{font-size:13px;color:var(--soft)}
.lbl{font-size:13px;font-weight:600;color:var(--soft);margin:0 0 6px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;margin:0 0 10px;box-shadow:var(--shadow)}
.ink{background:var(--ink);color:#fff;border:0}.ink .lbl{color:#9b978f}
.note{background:var(--accent-bg);color:#8a3a10;border-radius:12px;padding:10px 12px;margin:0 0 10px;font-size:14.5px}
button,.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;border:0;border-radius:14px;padding:12px 18px;
font-family:inherit;font-size:15px;font-weight:650;line-height:1.2;text-decoration:none;cursor:pointer;color:#fff;background:var(--ink);transition:transform .1s,filter .15s}
button:hover,.btn:hover{filter:brightness(1.15)}button:active,.btn:active{transform:scale(.985)}
button:focus-visible,.btn:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #ffc4ab;outline-offset:2px}
.or{background:var(--accent)}.or:hover{background:var(--accent-2);filter:none}
.ghost{background:transparent;color:var(--ink);border:1px solid var(--line-2)}.ghost:hover{background:#fff;filter:none}
.wide{width:100%}.row2{display:flex;gap:8px}.row2>*{flex:1}
button.link{background:none;color:var(--soft);min-height:0;padding:4px 0;font-weight:500;font-size:14px;text-decoration:underline}
input,textarea,select{width:100%;padding:12px 14px;border:1px solid var(--line-2);border-radius:14px;font:inherit;background:#fff;color:var(--ink);margin:4px 0 12px}
input:focus,textarea:focus,select:focus{outline:0;border-color:var(--ink);box-shadow:0 0 0 3px rgba(10,10,10,.08)}
textarea{resize:vertical;min-height:140px}
label{display:block;font-weight:600;font-size:14px}
.file{display:inline-flex;align-items:center;gap:6px;border:1px dashed #cfc9bd;border-radius:10px;padding:8px 12px;font-size:13.5px;color:var(--soft);background:var(--card);cursor:pointer;margin:0 0 12px}
.file input{display:none}
.pair{display:flex;gap:8px}.pair>*{flex:1;min-width:0}
.strip{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--line);border-radius:16px;background:var(--card);margin:0 0 12px;overflow:hidden}
.strip div{padding:12px 12px 10px;border-left:1px solid var(--line)}.strip div:first-child{border:0}
.strip b{display:block;font-size:24px;font-weight:700;letter-spacing:-.03em}.strip span{font-size:12px;color:var(--soft);font-weight:600}
.seg{display:flex;background:#ebe8e1;border-radius:12px;padding:3px;margin:0 0 12px}
.seg a{flex:1;text-align:center;padding:8px 4px;border-radius:9px;font-size:13.5px;font-weight:600;color:var(--soft);text-decoration:none}
.seg a.on{background:#fff;color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.08)}.seg em{font-size:12px;font-weight:700;font-style:normal;margin-left:4px;color:var(--accent)}
.case{display:flex;gap:12px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:13px 14px;margin-bottom:8px;text-decoration:none;color:var(--ink);transition:border-color .15s,transform .15s}
.case:hover{border-color:var(--line-2);transform:translateY(-1px)}.case.sel{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
.case .t{flex:1;min-width:0}.case strong{display:block;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.case small{display:block;color:var(--soft);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.case .go{color:var(--faint)}
.ico{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;flex:none}
.needs_you{background:var(--accent-bg);color:var(--accent)}.waiting{background:var(--wait-bg);color:var(--wait)}.closed{background:var(--done-bg);color:var(--done)}
.chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:650;padding:4px 10px;border-radius:99px}
.dot{width:7px;height:7px;border-radius:50%;background:currentColor}
.chip.needs_you .dot{animation:pulse 2.2s ease-in-out infinite}
@keyframes pulse{50%{opacity:.35}}
.back{display:inline-flex;align-items:center;gap:2px;font-size:14px;font-weight:500;color:var(--soft);text-decoration:none}
.prog{display:flex;gap:4px;margin:12px 0 4px}.prog i{flex:1;height:4px;border-radius:9px;background:var(--line)}.prog i.on{background:var(--ink)}.prog i.now{background:var(--accent)}
.plab{display:flex;justify-content:space-between;font-size:11.5px;font-weight:500;color:var(--faint);margin-bottom:12px}
.tabs{display:flex;gap:18px;border-bottom:1px solid var(--line);margin:0 0 12px;overflow-x:auto}
.tabs a{padding:8px 0;font-weight:600;font-size:14px;color:var(--soft);text-decoration:none;white-space:nowrap}.tabs a.on{color:var(--ink);box-shadow:inset 0 -2px 0 var(--ink)}
.tabs em{font-size:12px;font-weight:600;font-style:normal;color:var(--faint);margin-left:3px}
.said{font-size:16px;line-height:1.45;font-weight:500;margin:0 0 12px}
.mail .h{font-size:13px;color:var(--soft);border-bottom:1px solid var(--line);padding-bottom:9px;margin-bottom:10px}
.mail pre,pre.mail{white-space:pre-wrap;font:inherit;font-size:14.5px;margin:0}
.k{display:flex;justify-content:space-between;gap:12px;font-size:14px;padding:8px 0;border-top:1px solid var(--line)}.k:first-child{border:0;padding-top:0}.k span{color:var(--soft)}.k b{font-weight:600;text-align:right}
.acts p{display:flex;gap:10px;font-size:13.5px;margin:0 0 6px;color:var(--soft)}.acts .when{flex:none;width:52px;font-size:12.5px;color:var(--faint);padding-top:1px}
details{border-top:1px solid var(--line);padding:10px 0}details:first-of-type{border-top:0;padding-top:0}
summary{cursor:pointer;font-weight:600;font-size:14px;list-style:none}summary::-webkit-details-marker{display:none}
.busy{display:flex;gap:12px;align-items:center}
.spin{flex:none;width:22px;height:22px;border-radius:50%;border:2.5px solid var(--line);border-top-color:var(--accent);animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.empty{text-align:center;padding:28px 18px}.empty .big{width:52px;height:52px;margin:0 auto 10px;border-radius:16px;display:grid;place-items:center;background:var(--accent-bg);color:var(--accent)}
.hero-t{font-size:40px;line-height:1.02;letter-spacing:-.05em;font-weight:700;margin:26px 0 12px}
.lead{color:var(--soft);font-size:16px;margin:0 0 18px}
.nav{position:fixed;bottom:0;left:0;right:0;z-index:10;height:74px;border-top:1px solid var(--line);background:rgba(246,244,239,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;justify-content:space-around;align-items:center;padding-bottom:12px}
.nav a{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;font-weight:600;color:var(--faint);text-decoration:none;min-width:64px}.nav a.on{color:var(--ink)}
.nav .fab{width:54px;height:54px;border-radius:18px;background:var(--accent);color:#fff;display:grid;place-items:center;margin-top:-20px;box-shadow:0 12px 22px -10px rgba(255,90,31,.8)}
.nav .fab .i{width:22px;height:22px}
.side{display:none}
.strip.four{grid-template-columns:repeat(4,1fr)}.strip.four b{font-size:20px}.strip.four span{font-size:11px}
.picks{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 14px}
.pick{position:relative}.pick input{position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none}
.pick span{display:inline-block;padding:8px 12px;border-radius:10px;border:1px solid var(--line-2);background:#fff;font-size:13.5px;font-weight:500;cursor:pointer}
.pick input:checked+span{background:var(--ink);color:#fff;border-color:var(--ink)}
.pick input:focus-visible+span{outline:3px solid #ffc4ab;outline-offset:2px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:-4px 0 12px}
.chip-btn{min-height:0;padding:7px 11px;border-radius:10px;background:var(--card);color:var(--ink);border:1px solid var(--line-2);font-weight:500;font-size:13px;text-align:left}
.chip-btn:hover{background:#fff;filter:none}
.conns{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 0}.conns span{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:500;color:var(--soft);background:var(--card);border:1px solid var(--line);border-radius:99px;padding:5px 10px}
.conns em{font-style:normal;color:var(--faint)}.live{width:7px;height:7px;border-radius:50%;background:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.15)}
.pane-list{display:none}
#waking{position:fixed;left:16px;right:16px;bottom:90px;z-index:20;max-width:420px;margin:0 auto;background:var(--ink);color:#fff;border-radius:14px;padding:12px 16px;text-align:center;font-size:14px}
[hidden]{display:none!important}
${FLOW_CSS}
@media (min-width:960px){
  .top,.nav{display:none}
  .side{display:flex;flex-direction:column;gap:4px;position:fixed;left:0;top:0;bottom:0;width:232px;padding:20px 14px;border-right:1px solid var(--line);background:rgba(255,253,249,.7);z-index:5}
  .side .sn{display:flex;gap:10px;align-items:center;padding:9px 10px;border-radius:10px;color:var(--soft);font-weight:600;font-size:14px;text-decoration:none}
  .side .sn.on{background:#fff;color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.06)}.side .sn em{margin-left:auto;font-size:12px;font-weight:700;font-style:normal;color:var(--accent)}
  .side .bottom{margin-top:auto}.side .who{font-size:13px;color:var(--soft);padding:0 10px 8px}
  body.app main{margin-left:232px;max-width:none;padding:28px 36px 60px}
  body.app main.solo{max-width:760px}
  .split{display:grid;grid-template-columns:360px minmax(0,1fr);gap:28px;align-items:start}
  .pane-list{display:block;position:sticky;top:28px}
  #waking{bottom:24px}
  h1{font-size:32px}
}
@media (max-width:959px){.split>.pane-list{display:none}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

// `shell` adds the signed-in frame: sidebar on wide screens, top bar and bottom bar on phones.
export function page(title, body, { refresh = 0, shell = null, solo = false, publicNav = false } = {}) {
  const frame = shell ? `
<div class="top"><a class="logo" href="/">${mark(28)}<span class="wm">followthrough</span></a><a class="av" href="/settings" aria-label="You">${esc(shell.initials)}</a></div>
<aside class="side"><a class="logo" href="/" style="padding:4px 8px 18px">${mark(28)}<span class="wm">followthrough</span></a>
<a class="sn${shell.active === 'cases' ? ' on' : ''}" href="/">${icon('inbox')}Cases${shell.needs ? `<em>${shell.needs}</em>` : ''}</a>
<a class="sn${shell.active === 'new' ? ' on' : ''}" href="/new">${icon('plus')}New case</a>
<a class="sn${shell.active === 'you' ? ' on' : ''}" href="/settings">${icon('user')}You</a>
<div class="bottom">${shell.conns || ''}<div class="who" style="margin-top:10px">${esc(shell.email)}</div><form method="post" action="/signout"><input type="hidden" name="csrf" value="${esc(shell.csrf)}"><button class="ghost wide" type="submit">${icon('log-out')}Sign out</button></form></div></aside>` : `<div class="top" style="display:flex"><a class="logo" href="/">${mark(28)}<span class="wm">followthrough</span></a>${publicNav ? '<a class="btn ghost" href="/signin" style="min-height:38px;padding:6px 14px">Sign in</a>' : ''}</div>`;
  const nav = shell ? `<nav class="nav"><a class="${shell.active === 'cases' ? 'on' : ''}" href="/">${icon('inbox')}Cases</a><a href="/new" aria-label="New case"><span class="fab">${icon('plus')}</span></a><a class="${shell.active === 'you' ? 'on' : ''}" href="/settings">${icon('user')}You</a></nav>` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#f6f4ef">
${refresh && /^\d+(;url=\/[\w/?=&-]*)?$/.test(String(refresh)) ? `<meta http-equiv="refresh" content="${refresh}">` : ''}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<title>${esc(title)} · Followthrough</title><style>${css}</style>
<script src="/assets/app.js" defer></script></head>
<body class="${shell ? 'app' : 'public'}">${frame}<main class="${solo ? 'solo' : ''}">${body}</main>${nav}
<div id="waking" hidden>Waking up. This takes a few seconds.</div></body></html>`;
}
