import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJson, validateCase, createWriter } from '../src/writer.js';

test('JSON is read from plain or fenced answers, and bad answers are rejected', () => {
  assert.deepEqual(parseJson('{"a":1}'), { a: 1 });
  assert.deepEqual(parseJson('```json\n{"a":2}\n```'), { a: 2 });
  assert.deepEqual(parseJson('Here you go: {"a":3} hope it helps'), { a: 3 });
  for (const bad of ['', 'no json here', '{"a":', '[1,2]', null, undefined, 42]) assert.throws(() => parseJson(bad));
});

test('case details are checked in code; anything that does not fit is dropped', () => {
  const v = validateCase({
    title: '  Refund   from Acme  ', other_party: 'Acme', other_party_email: 'not-an-email',
    category: 'made-up', what_is_owed: 'refund', amount: '49.99', currency: 'gbp',
    dates: [{ label: 'Cancelled', date: '2026-08-31' }, { label: 'Bad', date: '2026-02-30' }, { label: '', date: '2026-01-01' }, { label: 'Text', date: 'next week' }],
  }, 'sentence');
  assert.equal(v.title, 'Refund from Acme');
  assert.equal(v.other_party_email, '');
  assert.equal(v.category, 'correspondence');
  assert.equal(v.amount, 49.99);
  assert.equal(v.currency, 'GBP');
  assert.deepEqual(v.dates, [{ label: 'Cancelled', date: '2026-08-31' }]);
  assert.throws(() => validateCase(null, 's'));
  assert.equal(validateCase({}, 'My landlord has not returned my deposit').title, 'My landlord has not returned my deposit');
  assert.equal(validateCase({ amount: -5, currency: 'USD' }, 's').amount, null);
  assert.equal(validateCase({ amount: -5, currency: 'USD' }, 's').currency, null);
});

function fakeGateway(answers) {
  const calls = [];
  return {
    calls,
    request: async (provider, method, path, { json }) => {
      calls.push(json.model);
      const next = answers.shift();
      if (next instanceof Error) throw next;
      return { choices: [{ message: { content: next } }] };
    },
  };
}

test('a busy or badly answering model moves on to the next one', async () => {
  const busy = () => Object.assign(new Error('busy'), { status: 429 });
  const gw = fakeGateway([busy(), busy(), 'not json', '{"title":"Deposit back","category":"deposits","dates":[]}']);
  const waits = [];
  const writer = createWriter({ gateway: gw, models: () => ['a', 'b', 'c'], log: () => {}, sleep: async (ms) => { waits.push(ms); } });
  const v = await writer.extractCase('My landlord kept my deposit', '2026-12-01');
  assert.equal(v.title, 'Deposit back');
  assert.deepEqual(gw.calls, ['a', 'a', 'b', 'c']); // the fastest model gets one short wait, then the next ones
  assert.deepEqual(waits, [1500]);
});

test('a model that refuses JSON mode is asked again without it', async () => {
  const gw = fakeGateway([Object.assign(new Error('bad request'), { status: 400 }), '{"title":"X"}']);
  const writer = createWriter({ gateway: gw, models: () => ['a'], log: () => {}, sleep: async () => {} });
  assert.equal((await writer.extractCase('something owed to me', '2026-12-01')).title, 'X');
  assert.deepEqual(gw.calls, ['a', 'a']);
});

test('when every model fails, the writer says so instead of making something up', async () => {
  const gw = fakeGateway(['nope', 'still nope']);
  const writer = createWriter({ gateway: gw, models: () => ['a', 'b'], log: () => {}, sleep: async () => {} });
  await assert.rejects(writer.extractCase('something owed to me', '2026-12-01'), /not available/);
});

test('NEAR AI is asked first when it is connected, and the free models are the backup', async () => {
  const gw = fakeGateway([Object.assign(new Error('down'), { status: 500 }), '{"title":"Refund","category":"refunds","dates":[]}']);
  gw.connections = async () => [{ provider: 'custom_api', display_name: 'NEAR AI' }];
  const providers = [];
  const orig = gw.request;
  gw.request = (p, ...rest) => { providers.push(p); return orig(p, ...rest); };
  const writer = createWriter({ gateway: gw, models: () => ['free'], log: () => {}, sleep: async () => {} });
  const v = await writer.extractCase('Refund please', '2026-12-01');
  assert.equal(v.title, 'Refund');
  assert.deepEqual(providers, ['near', 'openrouter']);
});
