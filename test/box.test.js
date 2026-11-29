import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { createBox } from '../src/box.js';

// A stand-in for Box behind the gateway; test fixture only.
function fakeBox({ failFirstUpload = false } = {}) {
  const folders = new Map(); const uploads = []; let n = 100; let fail = failFirstUpload;
  return { folders, uploads, request: async (provider, method, path, { json, form } = {}) => {
    assert.equal(provider, 'box');
    if (path === '/2.0/folders') {
      const key = `${json.parent.id}/${json.name}`;
      if (folders.has(key)) throw Object.assign(new Error('conflict'), { status: 409, body: { context_info: { conflicts: [{ id: folders.get(key) }] } } });
      folders.set(key, String(++n)); return { id: folders.get(key) };
    }
    if (path === '/upload/files/content') {
      if (fail) { fail = false; throw Object.assign(new Error('busy'), { status: 503 }); }
      const attrs = JSON.parse(form.get('attributes')); uploads.push(attrs); return { entries: [{ id: `f${uploads.length}` }] };
    }
    throw new Error(`unexpected ${path}`);
  } };
}

function setup() {
  const db = openDb(':memory:');
  const dir = mkdtempSync(join(tmpdir(), 'box-'));
  db.prepare("INSERT INTO users (email, created_at) VALUES ('o@example.test','n')").run();
  db.prepare("INSERT INTO cases (user_id, title, created_at, updated_at) VALUES (1, 'Gym refund', 'n', 'n')").run();
  for (const name of ['a.txt', 'b.txt']) {
    const p = join(dir, name); writeFileSync(p, name);
    db.prepare("INSERT INTO evidence (case_id, box_file_id, name, local_path, added_at) VALUES (1, '', ?, ?, 'n')").run(name, p);
  }
  return db;
}

test('proof is copied once into Followthrough / <case> in Box', async () => {
  const db = setup(); const gw = fakeBox();
  const box = createBox({ db, gateway: gw, log: () => {} });
  assert.equal(await box.sync(), 2);
  assert.equal(await box.sync(), 0); // nothing twice
  assert.deepEqual([...gw.folders.keys()], ['0/Followthrough', '101/Gym refund (1)']);
  assert.deepEqual(gw.uploads.map((u) => u.parent.id), ['102', '102']);
  assert.deepEqual(db.prepare('SELECT box_file_id FROM evidence ORDER BY id').pluck().all(), ['f1', 'f2']);
});

test('a failed upload is tried again on the next check', async () => {
  const db = setup(); const gw = fakeBox({ failFirstUpload: true });
  const box = createBox({ db, gateway: gw, log: () => {} });
  assert.equal(await box.sync(), 1);
  assert.equal(await box.sync(), 1);
  assert.equal(db.prepare("SELECT COUNT(*) FROM evidence WHERE box_file_id = ''").pluck().get(), 0);
});
