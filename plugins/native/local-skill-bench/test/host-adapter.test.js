import test from "node:test";
import assert from "node:assert/strict";
import { createHostExecutor } from "../lib/host-adapter.js";

test("host executor sends only the single fresh task and frozen controls", async () => {
  const calls = [];
  const ctx = {
    llm: {
      async *stream(options) {
        calls.push(options);
        yield { type: "text-delta", text: '{"ok":true}' };
        yield { type: "usage", usage: { inputTokens: 30, outputTokens: 5 } };
        yield { type: "finish", reason: { kind: "stop" } };
      },
    },
  };
  const execute = createHostExecutor(ctx).execute;
  const result = await execute({
    requestId: "req-one",
    system: "base rules",
    prompt: "task only",
    environment: { provider: "p", model: "m" },
    maxOutputTokens: 400,
    signal: new AbortController().signal,
  });
  assert.equal(result.text, '{"ok":true}');
  assert.equal(result.usage.inputTokens, 30);
  assert.equal(result.finishReason, "stop");
  assert.deepEqual(calls[0].messages, [
    { role: "user", content: [{ type: "text", text: "task only" }] },
  ]);
  assert.deepEqual(calls[0].tools, []);
  assert.equal(calls[0].system, "base rules");
  assert.equal(calls[0].maxTokens, 400);
  assert.equal(calls[0].sessionId, "req-one");
});
