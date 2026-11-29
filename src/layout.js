// Small server-rendered page shell. Light, phone first, plain words.
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const css = `
:root{--bg:#f4f6f5;--card:#fff;--ink:#16211d;--soft:#5d6b66;--line:#e2e8e5;--accent:#17734f;--accent-2:#0f5c3e;--accent-ink:#fff;--tint:#e8f4ee;
--warn:#8a4b00;--warn-bg:#fff4e0;--wait:#1d4f91;--wait-bg:#e8f0fb;--done:#4c5a55;--done-bg:#eceff0;--shadow:0 1px 2px rgba(16,33,27,.06),0 4px 14px rgba(16,33,27,.05)}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",sans-serif}
header{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.bar{max-width:600px;margin:0 auto;padding:12px 16px;display:flex;justify-content:space-between;align-items:center}
.brand{display:flex;align-items:center;gap:8px;color:var(--ink);text-decoration:none;font-weight:700;font-size:18px;letter-spacing:-.01em}
.brand svg{flex:none}
header form{margin:0}
main{max-width:600px;margin:0 auto;padding:20px 16px 48px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;margin:0 0 14px;box-shadow:var(--shadow)}
h1{font-size:26px;line-height:1.25;margin:4px 0 14px;letter-spacing:-.02em}
h2{font-size:18px;margin:0 0 10px}
p{margin:0 0 10px}
.lead{font-size:18px;color:var(--soft);margin:0 0 18px}
ol{padding-left:22px;margin:0}
li{margin:0 0 8px}
.soft{color:var(--soft)}
.small{font-size:15px}
.note{background:var(--warn-bg);color:var(--warn);border-radius:12px;padding:12px 14px;margin:0 0 12px}
.ok{background:var(--tint);color:var(--accent-2);border-radius:12px;padding:12px 14px;margin:0 0 12px}
button,.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;background:var(--accent);color:var(--accent-ink);border:0;border-radius:12px;padding:12px 20px;font-family:inherit;font-size:17px;font-weight:600;line-height:1.2;text-decoration:none;cursor:pointer}
button:hover,.btn:hover{background:var(--accent-2)}
.wide{width:100%}
button.quiet,.btn.quiet{background:#fff;color:var(--ink);border:1px solid var(--line);min-height:40px;padding:8px 14px;font-weight:500;font-size:15px}
button.quiet:hover{background:var(--bg)}
button.link{background:none;color:var(--soft);min-height:0;padding:6px 0;font-weight:500;font-size:15px;text-decoration:underline}
input,textarea,select{width:100%;padding:13px 14px;border:1px solid #cfd8d4;border-radius:12px;font:inherit;background:#fff;color:var(--ink);margin:0 0 14px}
input:focus,textarea:focus,select:focus{outline:3px solid #bfe3d1;border-color:var(--accent)}
textarea{resize:vertical}
label{display:block;font-weight:600;margin:0 0 6px}
.hint{font-size:15px;color:var(--soft);margin:-2px 0 8px}
.row{display:flex;align-items:center;gap:12px;padding:14px 0;border-top:1px solid var(--line);color:var(--ink);text-decoration:none}
.row:first-of-type{border-top:0;padding-top:4px}
.row .main{flex:1;min-width:0}
.row strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .sub{display:block;font-size:15px;color:var(--soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .go{color:var(--soft);font-size:20px}
.pair{display:flex;gap:10px}
.pair>*{flex:1;min-width:0}
.tag{display:inline-block;border-radius:999px;padding:3px 12px;font-size:14px;font-weight:600;margin:0 0 14px}
.tag.needs_you{background:var(--warn-bg);color:var(--warn)}
.tag.waiting{background:var(--wait-bg);color:var(--wait)}
.tag.closed{background:var(--done-bg);color:var(--done)}
.count{display:inline-block;min-width:24px;text-align:center;border-radius:999px;background:var(--bg);color:var(--soft);font-size:14px;padding:1px 8px;margin-left:6px;font-weight:600}
a{color:var(--accent)}
.back{display:inline-block;margin:0 0 6px;text-decoration:none;font-weight:500}
.facts p{display:flex;gap:10px;justify-content:space-between;border-top:1px solid var(--line);padding:9px 0;margin:0}
.facts p:first-of-type{border-top:0;padding-top:0}
.facts span.soft{flex:none}
.facts p>span:last-child{text-align:right}
.mail{border:1px solid var(--line);border-radius:12px;overflow:hidden;margin:0 0 14px}
.mail .head{background:var(--bg);padding:10px 14px;font-size:15px;color:var(--soft);border-bottom:1px solid var(--line)}
.mail .head b{color:var(--ink);font-weight:600}
.mail pre,pre.mail{white-space:pre-wrap;font:inherit;margin:0;padding:14px}
pre.mail{background:var(--bg);border:0}
.actions{display:flex;flex-direction:column;gap:10px;margin-top:6px}
.actions form{margin:0}
form+form{margin-top:10px}
details{border-top:1px solid var(--line);padding:10px 0}
details:first-of-type{border-top:0}
summary{cursor:pointer;font-weight:500}
.busy{display:flex;gap:14px;align-items:flex-start}
.spin{flex:none;width:26px;height:26px;border-radius:50%;border:3px solid var(--tint);border-top-color:var(--accent);animation:spin .9s linear infinite;margin-top:2px}
@keyframes spin{to{transform:rotate(360deg)}}
.timeline p{display:flex;gap:12px;margin:0 0 8px}
.timeline .when{flex:none;width:92px;color:var(--soft);font-size:15px}
.empty{text-align:center;padding:26px 18px}
.empty p{color:var(--soft)}
.total{font-size:26px;font-weight:700;letter-spacing:-.02em}
footer{max-width:600px;margin:0 auto;padding:0 16px 32px;color:var(--soft);font-size:14px;text-align:center}
#waking{position:fixed;left:16px;right:16px;bottom:16px;max-width:568px;margin:0 auto;background:var(--ink);color:#fff;border-radius:14px;padding:14px 16px;text-align:center;box-shadow:var(--shadow)}
[hidden]{display:none!important}
@media (prefers-reduced-motion:reduce){.spin{animation:none}}
`;

const logo = '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><rect width="26" height="26" rx="8" fill="#17734f"/><path d="M7.5 13.5l3.6 3.6 7.4-8.2" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// `nav` is extra HTML for the right side of the header, such as the sign out button.
export function page(title, body, { nav = '', refresh = 0 } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${refresh ? `<meta http-equiv="refresh" content="${Number(refresh)}">` : ''}
<title>${esc(title)} · Followthrough</title><style>${css}</style>
<script src="/assets/app.js" defer></script></head>
<body><header><div class="bar"><a class="brand" href="/">${logo}Followthrough</a>${nav}</div></header><main>${body}</main>
<div id="waking" hidden>Waking up. This takes a few seconds.</div></body></html>`;
}
