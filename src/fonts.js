import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// Geist and Geist Mono, served by the app itself: no outside requests.
const require = createRequire(import.meta.url);
const file = (pkg, name) => readFileSync(join(dirname(require.resolve(`${pkg}/package.json`)), 'files', name));
export const FONTS = {
  'geist.woff2': file('@fontsource-variable/geist', 'geist-latin-wght-normal.woff2'),
  'geist-mono.woff2': file('@fontsource-variable/geist-mono', 'geist-mono-latin-wght-normal.woff2'),
};
