import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

test('home page renders and health check answers', async () => {
  const app = createApp({ db: openDb(':memory:') });
  const home = await app.request('/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Followthrough/);
  const health = await app.request('/healthz');
  assert.deepEqual(await health.json(), { ok: true });
});
