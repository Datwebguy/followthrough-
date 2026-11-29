import { serve } from '@hono/node-server';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './src/db.js';
import { createApp } from './src/app.js';
import { createGateway } from './src/gateway.js';
import { createMailer } from './src/mailer.js';
import { createJobs } from './src/jobs.js';
import { withLease } from './src/lease.js';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || join(here, 'data');
const port = Number(process.env.PORT || 8080);

const db = openDb(join(dataDir, 'followthrough.db'));
const mailer = createMailer({ gateway: createGateway() });
const jobs = createJobs({ db, lease: withLease });
const app = createApp({ db, jobs, mailer, lease: withLease });

// 0.0.0.0 so the Sprite's web address can reach it.
serve({ fetch: app.fetch, hostname: '0.0.0.0', port }, () => {
  console.log(`Followthrough is listening on port ${port}`);
});
