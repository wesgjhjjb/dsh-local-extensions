import assert from 'node:assert/strict';
import test from 'node:test';
import { apply } from '../index.js';

function createHost() {
  const listeners = new Map();
  let command;
  let cleanup;
  return {
    listeners,
    sessions: {},
    emit(name, session) { listeners.get(name)?.listener(session); },
    get command() { return command; },
    get cleanup() { return cleanup; },
    on(name, listener, options) { listeners.set(name, { listener, options }); return () => listeners.delete(name); },
    effect(register) {
      const disposers = [];
      const result = register();
      if (result && typeof result[Symbol.iterator] === 'function') {
        for (const dispose of result) disposers.push(dispose);
      } else if (typeof result === 'function') {
        disposers.push(result);
      }
      cleanup = () => {
        for (const dispose of disposers.reverse()) dispose();
      };
      return cleanup;
    },
    commands: {
      register(definition) { command = definition; return () => { command = undefined; }; },
    },
  };
}

function autoReview(sessionId, overrides = {}) {
  return { provider: 'example', model: 'model-a', messages: [], purpose: 'auto-review', sessionId, ...overrides };
}

async function collect(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
}

test('captures Auto Review usage and forwards the downstream stream once', async () => {
  const host = createHost();
  apply(host, { maxRequestsPerSession: 1 });
  const { listener, options } = host.listeners.get('llm/stream');
  let downstreamCalls = 0;
  const chunks = [
    { type: 'usage', usage: { inputTokens: 7, outputTokens: 2, cacheReadTokens: 3 } },
    { type: 'finish', reason: { kind: 'stop' } },
  ];
  const observed = await collect(listener(autoReview('session-a'), () => {
    downstreamCalls += 1;
    return (async function* () { yield* chunks; })();
  }));
  const report = await host.command.handler({ agent: { session: { id: 'session-a' } } });
  assert.deepEqual(options, { global: true, prepend: true });
  assert.equal(downstreamCalls, 1);
  assert.deepEqual(observed, chunks);
  assert.deepEqual(JSON.parse(report.text), {
    sessionId: 'session-a',
    maxRequestsPerSession: 1,
    admittedRequests: 1,
    blockedRequests: 0,
    usageReportedRequests: 1,
    usageUnknownRequests: 0,
    usage: { inputTokens: 7, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 0, reasoningTokens: 0, accountedTokens: 12, providerTotalTokens: null },
    globalBlocks: { missingSessionId: 0, trackingCapacity: 0 },
    accounting: 'Reported provider usage only. This is not a monetary or token hard cap.',
  });
  const blocked = await collect(host.listeners.get('llm/stream').listener(autoReview('session-a'), () => {
    downstreamCalls += 1;
    return (async function* () {})();
  }));
  assert.equal(downstreamCalls, 1);
  assert.equal(blocked[0].reason.failure.code, 'REVIEW_BUDGET_REQUEST_LIMIT');
});

test('blocks a request at the configured per-session limit before dispatch', async () => {
  const host = createHost();
  apply(host, { maxRequestsPerSession: 1 });
  const { listener } = host.listeners.get('llm/stream');
  let downstreamCalls = 0;
  await collect(listener(autoReview('session-a'), () => { downstreamCalls += 1; return (async function* () { yield { type: 'finish', reason: { kind: 'stop' } }; })(); }));
  const blocked = await collect(listener(autoReview('session-a'), () => { downstreamCalls += 1; return (async function* () {})(); }));
  assert.equal(downstreamCalls, 1);
  assert.equal(blocked[0].reason.kind, 'error');
  assert.equal(blocked[0].reason.failure.code, 'REVIEW_BUDGET_REQUEST_LIMIT');
});

test('passes ordinary requests through without counting or consuming the stream', () => {
  const host = createHost();
  apply(host, { maxRequestsPerSession: 1 });
  const { listener } = host.listeners.get('llm/stream');
  let calls = 0;
  const downstream = (async function* () { yield { type: 'finish', reason: { kind: 'stop' } }; })();
  assert.equal(listener(autoReview('session-a', { purpose: undefined }), () => { calls += 1; return downstream; }), downstream);
  assert.equal(calls, 1);
});

test('marks failed and partially consumed review streams unknown', async () => {
  const host = createHost();
  apply(host, { maxRequestsPerSession: 2 });
  const { listener } = host.listeners.get('llm/stream');
  await collect(listener(autoReview('session-a'), () => (async function* () {
    yield { type: 'usage', usage: { inputTokens: 3, outputTokens: 1 } };
    yield { type: 'finish', reason: { kind: 'error', failure: { code: 'TEMP' } } };
  })()));
  const partial = listener(autoReview('session-a'), () => (async function* () { yield { type: 'text-delta', text: 'x' }; yield { type: 'usage', usage: { inputTokens: 9, outputTokens: 2 } }; })());
  for await (const chunk of partial) break;
  const report = JSON.parse((await host.command.handler({ agent: { session: { id: 'session-a' } } })).text);
  assert.equal(report.usageReportedRequests, 0);
  assert.equal(report.usageUnknownRequests, 2);
  assert.equal(report.usage.inputTokens, 0);
});

test('blocks calls without session identity and fails closed at tracking capacity', async () => {
  const host = createHost();
  apply(host, { maxRequestsPerSession: 2, maxTrackedSessions: 1 });
  const { listener } = host.listeners.get('llm/stream');
  let downstreamCalls = 0;
  const missing = await collect(listener(autoReview(undefined), () => { downstreamCalls += 1; return (async function* () {})(); }));
  const admitted = await collect(listener(autoReview('session-a'), () => (async function* () { yield { type: 'finish', reason: { kind: 'stop' } }; })()));
  const full = await collect(listener(autoReview('session-b'), () => { downstreamCalls += 1; return (async function* () {})(); }));
  const report = JSON.parse((await host.command.handler({ agent: { session: { id: 'session-a' } } })).text);
  assert.equal(downstreamCalls, 0);
  assert.equal(missing[0].reason.failure.code, 'REVIEW_BUDGET_SESSION_REQUIRED');
  assert.equal(full[0].reason.failure.code, 'REVIEW_BUDGET_SESSION_CAPACITY');
  assert.equal(admitted.at(-1).reason.kind, 'stop');
  assert.deepEqual(report.globalBlocks, { missingSessionId: 1, trackingCapacity: 1 });
});

test('releases tracking capacity after a session is disposed', async () => {
  const host = createHost();
  apply(host, { maxRequestsPerSession: 2, maxTrackedSessions: 1 });
  const { listener } = host.listeners.get('llm/stream');
  let downstreamCalls = 0;
  const first = await collect(listener(autoReview('session-a'), () => {
    downstreamCalls += 1;
    return (async function* () { yield { type: 'finish', reason: { kind: 'stop' } }; })();
  }));
  const blocked = await collect(listener(autoReview('session-b'), () => {
    downstreamCalls += 1;
    return (async function* () {})();
  }));

  host.emit('session/disposed', { id: 'session-a' });

  const admitted = await collect(listener(autoReview('session-b'), () => {
    downstreamCalls += 1;
    return (async function* () { yield { type: 'finish', reason: { kind: 'stop' } }; })();
  }));
  const report = JSON.parse((await host.command.handler({ agent: { session: { id: 'session-b' } } })).text);

  assert.equal(first.at(-1).reason.kind, 'stop');
  assert.equal(blocked[0].reason.failure.code, 'REVIEW_BUDGET_SESSION_CAPACITY');
  assert.equal(admitted.at(-1).reason.kind, 'stop');
  assert.equal(downstreamCalls, 2);
  assert.equal(report.admittedRequests, 1);
  assert.equal(report.globalBlocks.trackingCapacity, 1);
});

test('validates configuration and disposes listener and command', () => {
  assert.throws(() => apply(createHost(), { maxRequestsPerSession: 0 }));
  const host = createHost();
  apply(host);
  assert.ok(host.listeners.has('llm/stream'));
  assert.equal(host.listeners.has('session/disposed'), true);
  assert.equal(typeof host.command.handler, 'function');
  host.cleanup();
  assert.equal(host.listeners.has('llm/stream'), false);
  assert.equal(host.listeners.has('session/disposed'), false);
  assert.equal(host.command, undefined);
});
