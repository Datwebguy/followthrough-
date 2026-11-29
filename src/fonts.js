import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// Fonts from Fontsource (OFL), served from the app itself: no third-party requests.
const require = createRequire(import.meta.url);
const file = (pkg, name) => readFileSync(join(dirname(require.resolve(`${pkg}/package.json`)), 'files', name));
export const FONTS = {
  'jakarta.woff2': file('@fontsource-variable/plus-jakarta-sans', 'plus-jakarta-sans-latin-wght-normal.woff2'),
  'fraunces.woff2': file('@fontsource-variable/fraunces', 'fraunces-latin-wght-normal.woff2'),
};
