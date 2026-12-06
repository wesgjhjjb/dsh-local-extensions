import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeoutMutation, readTimeoutConfig } from '../timeout-config.js';

const snapshot = {
  status: 'ready',
  revision: 7,
  writable: true,
  value: { providers: { routeA: { api: 'openai-completions', models: [], streamIdleTimeoutMs: 480000 }, routeB: { models: [], streamIdleTimeoutMs: 300000 } } },
  base: { providers: { routeA: { api: 'openai-completions', streamIdleTimeoutMs: 300000 }, routeB: { streamIdleTimeoutMs: 300000 } } },
  user: { providers: { routeA: { streamIdleTimeoutMs: 480000 }, routeB: { models: [] } } },
};
const routeA = ['providers', 'routeA'];

test('reads effective timeout and whether user owns an override', () => {
  assert.deepEqual(readTimeoutConfig(snapshot, 'routeA', routeA), { valueMs: 480000, userOverride: true, baseMs: 300000 });
  assert.deepEqual(readTimeoutConfig(snapshot, 'routeB', ['providers', 'routeB']), { valueMs: 300000, userOverride: false, baseMs: 300000 });
});

test('writes only the timeout field and carries the current revision fence', () => {
  assert.deepEqual(buildTimeoutMutation(snapshot, 'llm-pi-ai', 'routeA', routeA, '720000'), {
    expectedRevision: 7,
    ops: [{ op: 'set', path: [...routeA, 'streamIdleTimeoutMs'], value: 720000 }],
  });
  assert.equal(buildTimeoutMutation(snapshot, 'llm-pi-ai', 'routeA', routeA, '0.5').ops[0].value, 0.5);
});

test('clears only the timeout override to restore inheritance', () => {
  assert.deepEqual(buildTimeoutMutation(snapshot, 'llm-pi-ai', 'routeA', routeA, null), {
    expectedRevision: 7,
    ops: [{ op: 'unset', path: [...routeA, 'streamIdleTimeoutMs'] }],
  });
});

test('rejects invalid values, owner, revision, read-only state, and paths', () => {
  for (const value of [0, -1, 2147483648, Infinity, NaN, 'abc', '']) {
    assert.throws(() => buildTimeoutMutation(snapshot, 'llm-pi-ai', 'routeA', routeA, value));
  }
  assert.throws(() => buildTimeoutMutation(snapshot, 'other-provider', 'routeA', routeA, 600000));
  assert.throws(() => buildTimeoutMutation({ ...snapshot, revision: undefined }, 'llm-pi-ai', 'routeA', routeA, 600000));
  assert.throws(() => buildTimeoutMutation({ ...snapshot, writable: false }, 'llm-pi-ai', 'routeA', routeA, 600000));
  assert.throws(() => buildTimeoutMutation(snapshot, 'llm-pi-ai', 'otherRoute', routeA, 600000));
  assert.throws(() => buildTimeoutMutation(snapshot, 'llm-pi-ai', 'routeA', ['providers', '__proto__'], 600000));
});
