// Small server-rendered page shell. Light, phone first, plain words.
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const css = `
:root{--bg:#f7f8fa;--card:#fff;--ink:#1c2430;--soft:#5b6675;--line:#e3e7ec;--accent:#1f7a5c;--accent-ink:#fff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{background:var(--card);border-bottom:1px solid var(--line);padding:14px 16px}
header a{color:var(--ink);text-decoration:none;font-weight:650;font-size:18px}
main{max-width:640px;margin:0 auto;padding:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 12px}
h1{font-size:22px;margin:8px 0 12px}
h2{font-size:17px;margin:0 0 8px}
p{margin:0 0 10px}
.soft{color:var(--soft)}
button,.btn{display:inline-block;background:var(--accent);color:var(--accent-ink);border:0;border-radius:10px;padding:12px 18px;font-size:16px;text-decoration:none;cursor:pointer}
input,textarea{width:100%;padding:12px;border:1px solid var(--line);border-radius:10px;font:inherit;background:#fff}
label{display:block;font-weight:600;margin:0 0 6px}
`;

export function page(title, body) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Followthrough</title><style>${css}</style></head>
<body><header><a href="/">Followthrough</a></header><main>${body}</main></body></html>`;
}
