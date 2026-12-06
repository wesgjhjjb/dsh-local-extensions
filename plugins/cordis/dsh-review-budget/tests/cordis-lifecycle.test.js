import assert from 'node:assert/strict';
import test from 'node:test';
import { Context } from '@deepseek-ai/cordis';
import { SessionStore } from '@deepseek-ai/dsh-session';
import { apply } from '../index.js';

async function collect(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
}

test('starts with a real Cordis SessionStore and releases capacity through context disposal events', async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  new SessionStore(ctx);
  let command;
  const host = ctx.extend({
    commands: {
      register(definition) {
        command = definition;
        return () => { command = undefined; };
      },
    },
  });

  assert.equal(typeof host.sessions.on, 'undefined');
  assert.doesNotThrow(() => apply(host, { maxTrackedSessions: 1 }));
  assert.equal(typeof command?.handler, 'function');

  const request = (sessionId) => host.waterfall('llm/stream', {
    purpose: 'auto-review', sessionId,
  }, () => (async function* () {
    yield { type: 'finish', reason: { kind: 'stop' } };
  })());

  assert.equal((await collect(request('session-a'))).at(-1).reason.kind, 'stop');
  assert.equal((await collect(request('session-b')))[0].reason.failure.code, 'REVIEW_BUDGET_SESSION_CAPACITY');
  host.emit('session/disposed', { id: 'session-a' });
  assert.equal((await collect(request('session-b'))).at(-1).reason.kind, 'stop');
  const report = JSON.parse(command.handler({ agent: { session: { id: 'session-a' } } }).text);
  assert.equal(report.admittedRequests, 0);

  await ctx.fiber.dispose();
  assert.equal(command, undefined);
  assert.equal((await collect(request('session-c'))).at(-1).reason.kind, 'stop');
});
