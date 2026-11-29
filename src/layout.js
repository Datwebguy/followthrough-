// Small server-rendered page shell. Light, phone first, plain words.
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const css = `
@font-face{font-family:"Jakarta";src:url(/assets/fonts/jakarta.woff2) format("woff2");font-weight:200 800;font-display:swap}
@font-face{font-family:"Fraunces";src:url(/assets/fonts/fraunces.woff2) format("woff2");font-weight:300 900;font-display:swap}
:root{
  /* Colours follow Radix Colors scales: jade for action, amber for "needs you", sky for "waiting". */
  --bg:#f6f8f7;--card:#ffffff;--ink:#0f1f1a;--soft:#5b6b65;--faint:#8a9893;--line:#e2eae6;--line-2:#d3ddd8;
  --jade:#12805c;--jade-2:#0b5e44;--jade-3:#29a383;--jade-tint:#e6f6ee;--jade-wash:#f0faf5;
  --amber:#8a5300;--amber-bg:#fff4d5;--amber-dot:#ffb224;
  --sky:#0b5f86;--sky-bg:#e3f3fb;--sky-dot:#4fb6e6;
  --gray:#58635f;--gray-bg:#edf0ef;--warn:#8a4b00;--warn-bg:#fff2dd;
  --r:18px;--shadow:0 1px 1px rgba(15,31,26,.04),0 8px 24px -12px rgba(15,31,26,.12);--shadow-lift:0 2px 4px rgba(15,31,26,.06),0 18px 40px -16px rgba(15,31,26,.22);
  --serif:"Fraunces",Georgia,"Times New Roman",serif;--sans:"Jakarta",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;background:var(--bg)}
body{margin:0;min-height:100vh;color:var(--ink);font:16.5px/1.6 var(--sans);
  background:radial-gradient(1200px 520px at -10% -12%,rgba(41,163,131,.16),transparent 60%),
             radial-gradient(900px 480px at 115% -8%,rgba(255,178,36,.14),transparent 60%),var(--bg);background-attachment:fixed}
.i{width:20px;height:20px;flex:none;vertical-align:-4px}
header{position:sticky;top:0;z-index:5;background:rgba(246,248,247,.78);backdrop-filter:saturate(1.4) blur(12px);-webkit-backdrop-filter:saturate(1.4) blur(12px);border-bottom:1px solid rgba(211,221,216,.7)}
.bar{max-width:620px;margin:0 auto;padding:12px 18px;display:flex;justify-content:space-between;align-items:center}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none;font:600 19px/1 var(--serif);letter-spacing:-.01em}
header form{margin:0}
main{max-width:620px;margin:0 auto;padding:22px 18px 56px}
main>*{animation:rise .5s cubic-bezier(.2,.7,.2,1) both}
main>*:nth-child(2){animation-delay:.04s}main>*:nth-child(3){animation-delay:.08s}main>*:nth-child(4){animation-delay:.12s}
main>*:nth-child(5){animation-delay:.16s}main>*:nth-child(6){animation-delay:.2s}main>*:nth-child(n+7){animation-delay:.24s}
@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:20px;margin:0 0 14px;box-shadow:var(--shadow)}
h1{font:600 31px/1.15 var(--serif);letter-spacing:-.02em;margin:6px 0 14px}
h2{font:700 15px/1.3 var(--sans);letter-spacing:.01em;margin:0 0 12px;display:flex;align-items:center;gap:8px}
h2 .i{color:var(--jade)}
p{margin:0 0 10px}
.eyebrow{font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--jade);margin:0 0 6px}
.lead{font-size:17.5px;color:var(--soft);margin:0 0 20px}
ol{padding-left:22px;margin:0}
li{margin:0 0 8px}
.soft{color:var(--soft)}
.small{font-size:14.5px}
.note{display:flex;gap:10px;background:var(--warn-bg);color:var(--warn);border-radius:14px;padding:12px 14px;margin:0 0 12px}
button,.btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;border:0;border-radius:14px;padding:12px 22px;
  font-family:inherit;font-size:16.5px;font-weight:700;line-height:1.2;text-decoration:none;cursor:pointer;color:#fff;
  background:linear-gradient(180deg,#169a6e 0%,#0e7352 100%);box-shadow:0 1px 0 rgba(255,255,255,.25) inset,0 8px 18px -8px rgba(14,115,82,.6);
  transition:transform .12s ease,box-shadow .2s ease,filter .2s ease}
button:hover,.btn:hover{filter:brightness(1.05);box-shadow:0 1px 0 rgba(255,255,255,.25) inset,0 12px 24px -10px rgba(14,115,82,.65)}
button:active,.btn:active{transform:translateY(1px) scale(.99)}
button:focus-visible,.btn:focus-visible,a:focus-visible{outline:3px solid #9fe0c4;outline-offset:2px}
.wide{width:100%}
button.quiet,.btn.quiet{background:#fff;color:var(--ink);border:1px solid var(--line-2);min-height:42px;padding:8px 14px;font-weight:600;font-size:15px;box-shadow:none}
button.quiet:hover,.btn.quiet:hover{background:var(--jade-wash);filter:none}
button.link{background:none;color:var(--soft);min-height:0;padding:6px 0;font-weight:600;font-size:14.5px;text-decoration:underline;box-shadow:none}
input,textarea,select{width:100%;padding:13px 14px;border:1px solid var(--line-2);border-radius:13px;font:inherit;background:#fff;color:var(--ink);margin:0 0 14px;transition:border-color .15s,box-shadow .15s}
input:focus,textarea:focus,select:focus{outline:0;border-color:var(--jade-3);box-shadow:0 0 0 4px rgba(41,163,131,.16)}
input[type=file]{padding:10px;background:var(--jade-wash);border-style:dashed}
textarea{resize:vertical}
label{display:block;font-weight:700;font-size:15px;margin:0 0 6px}
.hint{font-size:14.5px;color:var(--soft);margin:-2px 0 8px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 16px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 12px 10px;box-shadow:var(--shadow)}
.stat b{display:block;font:600 26px/1.1 var(--serif)}
.stat span{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--soft);font-weight:600}
.dot{width:8px;height:8px;border-radius:50%;flex:none}
.dot.needs_you{background:var(--amber-dot);box-shadow:0 0 0 4px rgba(255,178,36,.18);animation:pulse 2.4s ease-in-out infinite}
.dot.waiting{background:var(--sky-dot)}.dot.closed{background:#9aa6a1}.dot.back{background:var(--jade-3)}
@keyframes pulse{50%{box-shadow:0 0 0 7px rgba(255,178,36,0)}}
.list{display:flex;flex-direction:column;gap:10px}
.case{display:flex;align-items:center;gap:14px;padding:16px;background:var(--card);border:1px solid var(--line);border-radius:16px;color:var(--ink);text-decoration:none;box-shadow:var(--shadow);transition:transform .15s ease,box-shadow .2s ease,border-color .2s}
.case:hover{transform:translateY(-1px);box-shadow:var(--shadow-lift);border-color:var(--line-2)}
.case .ico{width:42px;height:42px;border-radius:13px;display:grid;place-items:center;flex:none}
.case .ico.needs_you{background:var(--amber-bg);color:var(--amber)}.case .ico.waiting{background:var(--sky-bg);color:var(--sky)}.case .ico.closed{background:var(--gray-bg);color:var(--gray)}
.case .main{flex:1;min-width:0}
.case strong{display:block;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.case .sub{display:block;font-size:14.5px;color:var(--soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.case .go{color:var(--faint)}
.section{display:flex;align-items:center;justify-content:space-between;margin:22px 2px 10px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--soft)}
.pair{display:flex;gap:10px}
.pair>*{flex:1;min-width:0}
.tag{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:700;margin:0 0 16px}
.tag.needs_you{background:var(--amber-bg);color:var(--amber)}.tag.waiting{background:var(--sky-bg);color:var(--sky)}.tag.closed{background:var(--gray-bg);color:var(--gray)}
a{color:var(--jade)}
.back{display:inline-flex;align-items:center;gap:4px;margin:0 0 4px;text-decoration:none;font-weight:600;font-size:15px}
.back .i{width:18px;height:18px}
.steps{display:flex;gap:6px;margin:0 0 16px}
.steps div{flex:1}
.steps i{display:block;height:6px;border-radius:99px;background:var(--line);overflow:hidden;position:relative}
.steps .done i{background:var(--jade-3)}
.steps .now i{background:var(--line)}
.steps .now i::after{content:"";position:absolute;inset:0;width:55%;border-radius:99px;background:var(--jade-3);animation:grow 1.2s ease-out both}
@keyframes grow{from{width:0}}
.steps span{display:block;font-size:11.5px;font-weight:700;color:var(--faint);margin-top:6px;letter-spacing:.02em}
.steps .done span,.steps .now span{color:var(--jade-2)}
.facts p{display:flex;gap:12px;justify-content:space-between;border-top:1px solid var(--line);padding:10px 0;margin:0}
.facts p:first-of-type{border-top:0;padding-top:0}
.facts span.soft{flex:none}
.facts p>span:last-child{text-align:right;font-weight:600}
.quote{font:400 19px/1.5 var(--serif);color:var(--ink);margin:0}
.mail{border:1px solid var(--line);border-radius:16px;overflow:hidden;margin:0 0 14px;background:#fff}
.mail .head{background:linear-gradient(180deg,var(--jade-wash),#fff);padding:12px 14px;font-size:14.5px;color:var(--soft);border-bottom:1px solid var(--line)}
.mail .head b{color:var(--ink);font-weight:700}
.mail .pad{padding:14px 14px 0}
.mail pre,pre.mail{white-space:pre-wrap;font:inherit;margin:0;padding:14px}
.actions{display:flex;flex-direction:column;gap:10px;margin-top:4px}
.actions form{margin:0}
form+form{margin-top:10px}
details{border-top:1px solid var(--line);padding:12px 0}
details:first-of-type{border-top:0;padding-top:0}
summary{cursor:pointer;font-weight:600;list-style:none;display:flex;gap:8px;align-items:center}
summary::-webkit-details-marker{display:none}
.busy{display:flex;gap:14px;align-items:flex-start;background:linear-gradient(135deg,#fff,var(--jade-wash))}
.spin{flex:none;width:28px;height:28px;border-radius:50%;border:3px solid var(--jade-tint);border-top-color:var(--jade);animation:spin .9s linear infinite;margin-top:2px}
@keyframes spin{to{transform:rotate(360deg)}}
.timeline{position:relative;padding-left:18px}
.timeline::before{content:"";position:absolute;left:4px;top:6px;bottom:6px;width:2px;background:var(--line)}
.timeline p{position:relative;margin:0 0 12px}
.timeline p::before{content:"";position:absolute;left:-18px;top:8px;width:10px;height:10px;border-radius:50%;background:#fff;border:2px solid var(--jade-3)}
.timeline .when{display:block;font-size:13px;color:var(--faint);font-weight:600}
.hero{position:relative;overflow:hidden;border-radius:24px;padding:28px 22px 24px;margin:0 0 16px;color:#fff;
  background:radial-gradient(420px 240px at 90% 0%,rgba(255,178,36,.45),transparent 60%),radial-gradient(500px 300px at 0% 100%,rgba(41,163,131,.7),transparent 60%),linear-gradient(160deg,#0f3d2e,#0b5e44);box-shadow:var(--shadow-lift)}
.hero h1{color:#fff;font-size:34px;margin:10px 0 10px}
.hero p{color:rgba(255,255,255,.86);font-size:17px;margin:0}
.hero .mark{width:48px;height:48px}
.ticks{display:grid;gap:10px;margin:4px 0 0;padding:0;list-style:none}
.ticks li{display:flex;gap:10px;align-items:flex-start;margin:0}
.ticks .i{color:var(--jade)}
.empty{text-align:center;padding:30px 20px}
.empty .big{width:58px;height:58px;margin:0 auto 10px;border-radius:18px;display:grid;place-items:center;background:var(--jade-tint);color:var(--jade)}
.empty .big .i{width:28px;height:28px}
.empty p{color:var(--soft)}
.total{font:600 30px/1.1 var(--serif);letter-spacing:-.02em;margin:0}
footer{max-width:620px;margin:0 auto;padding:0 18px 36px;color:var(--faint);font-size:13.5px;text-align:center}
#waking{position:fixed;left:16px;right:16px;bottom:18px;max-width:560px;margin:0 auto;background:var(--ink);color:#fff;border-radius:16px;padding:14px 16px;text-align:center;box-shadow:var(--shadow-lift);animation:rise .3s ease both}
[hidden]{display:none!important}
@media (min-width:640px){h1{font-size:36px}.hero h1{font-size:40px}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

// The mark: a path that loops round and finishes as a tick, for "followed through".
export const logo = (size = 30) => `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1fae7c"/><stop offset="1" stop-color="#0b5e44"/></linearGradient></defs><rect width="32" height="32" rx="10" fill="url(#lg)"/><path d="M9.5 20.5c-2.2-3.6-.9-8.6 3.3-10.4 3.9-1.7 8.3.2 9.6 4" fill="none" stroke="#ffe7a6" stroke-width="2.4" stroke-linecap="round"/><path d="M10.5 16.8l4.2 4.2 8.8-9.3" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// `nav` is extra HTML for the right side of the header, such as the sign out button.
export function page(title, body, { nav = '', refresh = 0 } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${refresh ? `<meta http-equiv="refresh" content="${Number(refresh)}">` : ''}
<title>${esc(title)} · Followthrough</title><style>${css}</style>
<script src="/assets/app.js" defer></script></head>
<body><header><div class="bar"><a class="brand" href="/">${logo()}Followthrough</a>${nav}</div></header><main>${body}</main>
<div id="waking" hidden>Waking up. This takes a few seconds.</div></body></html>`;
}
