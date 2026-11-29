import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMailer } from '../src/mailer.js';

test('a reply whose id the connector refuses is read from its conversation', async () => {
  const calls = [];
  const gateway = { request: async (p, m, path) => {
    calls.push(path);
    if (path === '/v0/auth/me') return { inbox_id: 'box@x' };
    if (path.includes('/threads/t1')) return { messages: [{ message_id: '<a=b+c@mail.gmail.com>', extracted_text: 'Reply text' }] };
    throw Object.assign(new Error('refused'), { status: 403 });
  } };
  const m = await createMailer({ gateway }).get('<a=b+c@mail.gmail.com>', 't1');
  assert.equal(m.extracted_text, 'Reply text');
  assert.ok(!calls.some((c) => c.includes('/messages/')));
});
