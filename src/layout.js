// Small server-rendered page shell. Light, phone first, plain words.
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const css = `
:root{--bg:#f7f8fa;--card:#fff;--ink:#1c2430;--soft:#5b6675;--line:#e3e7ec;--accent:#1f7a5c;--accent-ink:#fff;--warn:#8a4b00;--warn-bg:#fff4e0}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{background:var(--card);border-bottom:1px solid var(--line);padding:14px 16px;display:flex;justify-content:space-between;align-items:center}
header a{color:var(--ink);text-decoration:none;font-weight:650;font-size:18px}
header form{margin:0}
main{max-width:640px;margin:0 auto;padding:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 12px}
h1{font-size:22px;margin:8px 0 12px}
h2{font-size:17px;margin:0 0 8px}
p{margin:0 0 10px}
ol{padding-left:20px;margin:0}
li{margin:0 0 8px}
.soft{color:var(--soft)}
.note{background:var(--warn-bg);color:var(--warn);border-radius:10px;padding:10px 12px;margin:0 0 12px}
button,.btn{display:inline-block;background:var(--accent);color:var(--accent-ink);border:0;border-radius:10px;padding:12px 18px;font-size:16px;text-decoration:none;cursor:pointer}
button.quiet{background:transparent;color:var(--soft);padding:6px 10px;border:1px solid var(--line)}
input,textarea,select{width:100%;padding:12px;border:1px solid var(--line);border-radius:10px;font:inherit;background:#fff;margin:0 0 12px}
label{display:block;font-weight:600;margin:0 0 6px}
.row{display:block;padding:10px 0;border-top:1px solid var(--line);color:var(--ink);text-decoration:none}
.row:first-of-type{border-top:0}
.row span{display:block;font-size:14px}
.pair{display:flex;gap:8px}
.pair>*{flex:1}
.tag{display:inline-block;background:#e7f3ee;color:var(--accent);border-radius:999px;padding:2px 10px;font-size:14px;margin:0 0 12px}
a{color:var(--accent)}
pre.mail{white-space:pre-wrap;font:inherit;background:var(--bg);border-radius:10px;padding:12px;margin:0 0 12px}
form+form{margin-top:8px}
details{border-top:1px solid var(--line);padding:8px 0}
summary{cursor:pointer}
#waking{position:fixed;left:16px;right:16px;bottom:16px;background:var(--ink);color:#fff;border-radius:12px;padding:12px 16px;text-align:center}
[hidden]{display:none!important}
`;

// `nav` is extra HTML for the right side of the header, such as the sign out button.
export function page(title, body, { nav = '', refresh = 0 } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${refresh ? `<meta http-equiv="refresh" content="${Number(refresh)}">` : ''}
<title>${esc(title)} · Followthrough</title><style>${css}</style>
<script src="/assets/app.js" defer></script></head>
<body><header><a href="/">Followthrough</a>${nav}</header><main>${body}</main>
<div id="waking" hidden>Waking up. This takes a few seconds.</div></body></html>`;
}
