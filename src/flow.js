import { icon } from './icons.js';

// The product's journey as an animated flow of icons: a pulse travels the line and lights each step in turn.
const STEPS = [['file-text', 'Tell'], ['pen-line', 'Draft'], ['circle-check', 'Approve'], ['message-square-reply', 'Reply'], ['flag', 'Outcome']];

export const flow = () => `<div class="flow" role="img" aria-label="Tell, draft, approve, reply, outcome">
<div class="flow-line"><i></i></div>
${STEPS.map(([ic, label], i) => `<div class="node" style="--i:${i}"><span>${icon(ic)}</span><b>${label}</b></div>`).join('')}
</div>`;

export const FLOW_CSS = `
.flow{position:relative;display:flex;justify-content:space-between;margin:8px 0 22px;padding:0 4px}
.flow-line{position:absolute;left:30px;right:30px;top:23px;height:2px;background:var(--line);overflow:hidden;border-radius:2px}
.flow-line i{position:absolute;top:0;bottom:0;width:30%;background:linear-gradient(90deg,transparent,var(--accent),transparent);animation:sweep 5s linear infinite}
@keyframes sweep{from{left:-30%}to{left:100%}}
.node{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:7px;width:58px}
.node span{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;background:var(--card);border:1px solid var(--line);color:var(--soft);
  animation:light 5s ease-in-out infinite;animation-delay:calc(var(--i) * 1s)}
.node span .i{width:20px;height:20px}
.node b{font-size:12px;font-weight:600;color:var(--soft)}
@keyframes light{0%,100%{transform:none;background:var(--card);color:var(--soft);border-color:var(--line);box-shadow:none}
  8%,18%{transform:translateY(-3px);background:var(--ink);color:#fff;border-color:var(--ink);box-shadow:0 10px 20px -10px rgba(0,0,0,.5)}
  26%{transform:none;background:var(--accent-bg);color:var(--accent);border-color:#ffd2bf;box-shadow:none}}
.chips2{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.chips2 span{display:inline-flex;align-items:center;gap:7px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 11px;font-size:13px;color:var(--soft)}
.chips2 b{color:var(--ink);font-weight:700}
.chips2 .i{width:16px;height:16px;color:var(--accent)}
`;
