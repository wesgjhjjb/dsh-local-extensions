import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { BenchStore } from "../lib/store.js";
import { Workbench } from "../lib/workbench.js";

async function fixture(t, execute) {
  const root = await mkdtemp(path.join(os.tmpdir(), "bench-ui-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const skillPath = path.join(root, "sample");
  await mkdir(skillPath);
  await writeFile(
    path.join(skillPath, "SKILL.md"),
    "---\nname: example\ndescription: Structured JSON extraction.\n---\nOnly return JSON.",
  );
  const bench = new Workbench({
    store: new BenchStore(path.join(root, "data")),
    executor: { execute },
    snapshotEnvironment: async (draft) => ({
      provider: draft.provider,
      model: draft.model,
    }),
    listProviders: () => [{ id: "fixture", name: "Fixture" }],
    defaultModel: () => ({ provider: "fixture", model: "fixture-model" }),
    home: root,
  });
  t.after(() => bench.dispose());
  await bench.ready;
  await bench.handle(
    "import-skill",
    {},
    { value: { data: { importPath: skillPath } } },
  );
  await bench.handle(
    "freeze-plan",
    {},
    {
      value: {
        data: {
          provider: "fixture",
          model: "fixture-model",
          maxCalls: 10,
          maxOutputTokens: 400,
          perCallSeconds: 1,
          totalSeconds: 4,
        },
      },
    },
  );
  return bench;
}

test("native actions import, freeze, run, and expose auditable synthetic results", async (t) => {
  const requests = [];
  const bench = await fixture(t, async (request) => {
    requests.push(request);
    return { text: "{}", finishReason: "stop" };
  });
  assert.match(bench.data().planSummary, /已冻结 5题/);
  let release;
  const finished = new Promise((resolve) => {
    release = bench.subscribe({}, (data) => {
      if (data.runStatus.startsWith("已结束")) resolve(data);
    });
  });
  await bench.handle("start");
  const final = await finished;
  release();
  assert.equal(requests.length, 10);
  assert.match(final.recommendation, /演示/);
  assert.match(final.recommendation, /证据不足/);
  assert.equal(final.recordItems.length, 10);
  assert.equal(new Set(requests.map((r) => r.requestId)).size, 10);
  assert.ok(requests.every((r) => !Object.hasOwn(r, "expected")));
});

test("double start cannot create concurrent experiments and stop is observable", async (t) => {
  let count = 0;
  let dispatched;
  const called = new Promise((r) => {
    dispatched = r;
  });
  const bench = await fixture(t, async () => {
    count++;
    dispatched();
    return new Promise(() => {});
  });
  await bench.handle("start");
  await called;
  const second = await bench.handle("start");
  assert.match(second.toast, /已有/);
  let release;
  const stopped = new Promise((resolve) => {
    release = bench.subscribe({}, (data) => {
      if (data.runStatus.startsWith("已停止")) resolve(data);
    });
  });
  await bench.handle("stop");
  const final = await stopped;
  release();
  assert.equal(count, 1);
  assert.match(final.coverageSummary, /1\/10/);
});
