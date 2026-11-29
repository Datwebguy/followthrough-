import http from 'node:http';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

// Keep-awake holds through the Sprite's Tasks API. While at least one hold is live the
// Sprite does not pause, so work in progress is not cut off. Outside a Sprite this does nothing.
const SOCKET = '/.sprite/api.sock';
const EXPIRE = '5m';
const HEARTBEAT_MS = 60_000;

function call(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({
      socketPath: SOCKET, path, method,
      headers: { host: 'sprite', 'content-type': 'application/json', ...(data ? { 'content-length': Buffer.byteLength(data) } : {}) },
    }, (res) => {
      let text = '';
      res.on('data', (d) => (text += d));
      res.on('end', () => resolve({ status: res.statusCode, text }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('Tasks API timed out')));
    if (data) req.write(data);
    req.end();
  });
}

export const insideSprite = () => existsSync(SOCKET);

export async function acquireLease(purpose, log = () => {}) {
  const name = `${purpose}-${randomUUID().slice(0, 8)}`;
  if (!insideSprite()) return { name, release: async () => {} };
  const put = () => call('PUT', `/v1/tasks/${encodeURIComponent(name)}`, { expire: EXPIRE });
  try {
    const res = await put();
    if (res.status >= 300) log(`keep-awake ${name}: could not start (${res.status})`);
  } catch (err) {
    // Failing to hold the Sprite awake must never stop the work itself.
    log(`keep-awake ${name}: could not start (${err.message})`);
  }
  const beat = setInterval(() => put().catch((e) => log(`keep-awake ${name}: refresh failed (${e.message})`)), HEARTBEAT_MS);
  beat.unref();
  let released = false;
  return {
    name,
    async release() {
      if (released) return;
      released = true;
      clearInterval(beat);
      try { await call('DELETE', `/v1/tasks/${encodeURIComponent(name)}`); }
      catch (err) { log(`keep-awake ${name}: release failed (${err.message})`); }
    },
  };
}

export async function withLease(purpose, fn, log) {
  const lease = await acquireLease(purpose, log);
  try { return await fn(); } finally { await lease.release(); }
}
