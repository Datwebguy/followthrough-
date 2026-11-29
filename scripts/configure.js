// Saves addresses on the Sprite's own disk. Usage:
//   node scripts/configure.js owner you@example.com      the only address that can sign in
//   node scripts/configure.js public_url https://...     where sign-in links point
// These are settings, not secrets.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db.js';
import { setSetting, getSetting } from '../src/settings.js';
import { normaliseEmail } from '../src/auth.js';

const here = dirname(fileURLToPath(import.meta.url));
const db = openDb(join(process.env.DATA_DIR || join(here, '..', 'data'), 'followthrough.db'));
const [what, value] = process.argv.slice(2);

if (what === 'owner') {
  const email = normaliseEmail(value);
  if (!email) { console.error('That is not an email address.'); process.exit(1); }
  setSetting(db, 'owner_email', email);
  console.log('Saved the sign-in address.');
} else if (what === 'public_url') {
  if (!/^https:\/\/[^\s/]+\/?$/.test(value ?? '')) { console.error('Use a link like https://name.sprites.app'); process.exit(1); }
  setSetting(db, 'public_url', value.replace(/\/$/, ''));
  console.log('Saved the public link.');
} else if (what === 'show') {
  console.log('owner set:', Boolean(getSetting(db, 'owner_email')), '| public link:', getSetting(db, 'public_url') ?? 'not set');
} else {
  console.error('Usage: node scripts/configure.js owner|public_url <value>  or  show');
  process.exit(1);
}
