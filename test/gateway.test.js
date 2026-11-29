import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../src/gateway.js';

// A stand-in for the Sprites gateway; test fixture only.
function fakeGateway() {
  const state = { providers: [], lists: 0, calls: [] };
  const fetchImpl = async (url, init = {}) => {
    if (url.endsWith('/list')) {
      state.lists++;
      return new Response(JSON.stringify({ connections: state.providers.map((p) => ({ provider: p, gateway_base_url: `https://gw.test/${p}/c1` })) }));
    }
    state.calls.push({ url, init });
    return new Response(JSON.stringify({ ok: true }));
  };
  return { state, gateway: createGateway({ fetchImpl }) };
}

test('a connector granted after the list was read is found without a restart', async () => {
  const { state, gateway } = fakeGateway();
  state.providers = ['openrouter'];
  await gateway.connections();
  state.providers = ['openrouter', 'agentmail'];
  const res = await gateway.request('agentmail', 'GET', '/v0/auth/me');
  assert.deepEqual(res, { ok: true });
  assert.equal(state.calls[0].url, 'https://gw.test/agentmail/c1/v0/auth/me');
});

test('calls carry no Authorization header', async () => {
  const { state, gateway } = fakeGateway();
  state.providers = ['agentmail'];
  await gateway.request('agentmail', 'POST', '/v0/x', { json: { a: 1 }, headers: { 'Idempotency-Key': 'k' } });
  const headers = state.calls[0].init.headers;
  assert.ok(!Object.keys(headers).some((h) => h.toLowerCase() === 'authorization'));
  assert.equal(headers['Idempotency-Key'], 'k');
});

test('a connector that is really missing is reported', async () => {
  const { gateway } = fakeGateway();
  await assert.rejects(gateway.request('box', 'GET', '/x'), /box is not connected/);
});
