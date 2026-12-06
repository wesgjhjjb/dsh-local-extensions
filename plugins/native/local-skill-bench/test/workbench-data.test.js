import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { BenchStore } from "../lib/store.js";
import { Workbench } from "../lib/workbench.js";
import {
  buildWorkbenchData,
  buildDesktopState,
} from "../lib/workbench-data.js";

async function createWorkbench(t) {
  const root = await mkdtemp(path.join(tmpdir(), "bench-projection-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const workbench = new Workbench({
    store: new BenchStore(path.join(root, "data")),
    executor: { execute: async () => ({ text: "{}", finishReason: "stop" }) },
    snapshotEnvironment: async () => ({}),
    home: root,
  });
  t.after(() => workbench.dispose());
  await workbench.ready;
  return workbench;
}

test("native and desktop projections share selection, run and report scope", async (t) => {
  const workbench = await createWorkbench(t);
  const scope = { sessionId: "projection-test" };
  assert.equal(buildWorkbenchData(workbench, scope).overview[0][1], "尚未导入");
  assert.equal(buildDesktopState(workbench, scope).run, null);
  assert.equal(buildDesktopState(workbench, scope).report, null);
  workbench.runs = [
    {
      id: "demo-run",
      status: "completed",
      startedAt: "2026-12-01T00:00:00.000Z",
      plan: {
        cases: Array.from({ length: 5 }, (_, index) => ({
          id: "case-" + index,
        })),
        skill: { name: "Sample", fingerprint: "f".repeat(64), supported: true },
        environment: { provider: "fixture", model: "fixture-model" },
        budget: { maxCalls: 10, maxOutputTokens: 100 },
        fingerprint: "p".repeat(64),
        provenance: { demo: true },
      },
      records: [],
    },
  ];
  const native = buildWorkbenchData(workbench, scope);
  const desktop = buildDesktopState(workbench, scope);
  assert.match(native.recommendation, /演示数据/);
  assert.equal(desktop.report.scope.synthetic, true);
  assert.equal(desktop.report.recommendation, "insufficient_evidence");
});
