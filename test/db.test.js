import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, migrate } from '../src/db.js';

const expected = ['users','sessions','sign_in_links','cases','messages','drafts','deadlines','evidence','events','settings'];

test('migrations create every table', () => {
  const db = openDb(':memory:');
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").pluck().all();
  for (const t of expected) assert.ok(names.includes(t), `missing table ${t}`);
});

test('migrations run once and in order', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mig-'));
  writeFileSync(join(dir, '002_b.sql'), 'CREATE TABLE b (x INTEGER);');
  writeFileSync(join(dir, '001_a.sql'), 'CREATE TABLE a (x INTEGER);');
  const db = openDb(':memory:');
  const first = migrate(db, dir);
  assert.deepEqual(first, ['001_a.sql', '002_b.sql']);
  assert.deepEqual(migrate(db, dir), []);
});

test('a failing migration changes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mig-'));
  writeFileSync(join(dir, '001_bad.sql'), 'CREATE TABLE ok (x INTEGER); NOT SQL;');
  const db = openDb(':memory:');
  assert.throws(() => migrate(db, dir));
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").pluck().all();
  assert.ok(!names.includes('ok'));
});

test('case status only accepts the three allowed values', () => {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO users (email, created_at) VALUES ('t@example.test', 'now')").run();
  assert.throws(() => db.prepare("INSERT INTO cases (user_id,title,status,created_at,updated_at) VALUES (1,'x','oops','n','n')").run());
});
