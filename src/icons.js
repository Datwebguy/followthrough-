import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// Icons from Lucide (lucide-static, ISC licence), inlined so pages make no outside requests.
const require = createRequire(import.meta.url);
const dir = join(dirname(require.resolve('lucide-static/package.json')), 'icons');
const NAMES = ['inbox', 'clock', 'circle-check', 'mail', 'paperclip', 'calendar', 'arrow-right', 'plus', 'log-out', 'file-text',
  'shield-check', 'hourglass', 'send', 'message-square-reply', 'circle-dashed', 'chevron-right', 'chevron-left', 'pencil', 'wallet', 'trash-2', 'refresh-cw', 'lock', 'user', 'settings', 'check', 'x', 'pen-line', 'flag'];
const cache = Object.fromEntries(NAMES.map((n) => [n, readFileSync(join(dir, `${n}.svg`), 'utf8')
  .replace(/<!--[\s\S]*?-->/g, '').replace(/\s(width|height)="24"/g, '').replace('class="lucide', 'aria-hidden="true" class="i lucide').replace(/\s+/g, ' ').trim()]));

export const icon = (name) => cache[name] ?? '';
