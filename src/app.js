import { Hono } from 'hono';
import { page } from './layout.js';

export function createApp({ db }) {
  const app = new Hono();

  app.get('/', (c) =>
    c.html(page('Home', `<h1>Followthrough</h1>
<div class="card"><p>Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.</p></div>`))
  );

  // Lets the platform and the daily check confirm the app is up and its database opens.
  app.get('/healthz', (c) => {
    db.prepare('SELECT 1').get();
    return c.json({ ok: true });
  });

  return app;
}
