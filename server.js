import { serve } from '@hono/node-server';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './src/db.js';
import { createApp } from './src/app.js';
import { createGateway } from './src/gateway.js';
import { createMailer } from './src/mailer.js';
import { createJobs } from './src/jobs.js';
import { withLease } from './src/lease.js';
import { createWriter } from './src/writer.js';
import { createBox } from './src/box.js';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || join(here, 'data');
const port = Number(process.env.PORT || 8080);

const db = openDb(join(dataDir, 'followthrough.db'));
const gateway = createGateway();
const mailer = createMailer({ gateway });
const writer = createWriter({ gateway });
const jobs = createJobs({ db, lease: withLease });
const box = createBox({ db, gateway });
const app = createApp({ db, jobs, mailer, writer, box, lease: withLease, uploadsDir: join(dataDir, 'uploads'),
  connectors: async () => (await gateway.connections()).map((c) => c.provider) });

// 0.0.0.0 so the Sprite's web address can reach it.
serve({ fetch: app.fetch, hostname: '0.0.0.0', port }, () => {
  console.log(`Followthrough is listening on port ${port}`);
});
