import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { BenchStore } from "../lib/store.js";

const snapshot = {
  name: "Demo",
  fingerprint: createHash("sha256")
    .update(`SKILL.md\0${Buffer.from("eA==", "base64").toString("hex")}`)
    .digest("hex"),
  files: [{ path: "SKILL.md", contentBase64: "eA==" }],
  body: "x",
};
const run = {
  id: "run-1",
  status: "completed",
  plan: {},
  records: [{ id: "record-1", rawOutput: "raw evidence" }],
  report: { recommendation: "no_effect" },
};

test("BenchStore persists snapshots, raw run evidence, settings and Markdown report atomically", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bench-store-"));
  try {
    const store = new BenchStore(dir);
    await store.saveSkill(snapshot);
    assert.equal(
      (await store.getSkill(snapshot.fingerprint)).files[0].contentBase64,
      "eA==",
    );
    await store.saveRun({ ...run, markdown: "# original evidence" });
    assert.equal(
      (await store.getRun("run-1")).records[0].rawOutput,
      "raw evidence",
    );
    assert.equal((await store.listRuns()).length, 1);
    await store.saveSettings({ theme: "plain" });
    assert.deepEqual(await store.getSettings(), { theme: "plain" });
    assert.equal((await store.listSkills()).length, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("BenchStore marks a persisted running run interrupted on read and rejects traversal IDs", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bench-store-"));
  try {
    const store = new BenchStore(dir);
    await store.saveRun({ ...run, id: "interrupted", status: "running" });
    assert.equal((await store.getRun("interrupted")).status, "interrupted");
    await assert.rejects(store.getRun("../outside"), /identifier/i);
    await assert.rejects(
      store.saveSkill({ ...snapshot, fingerprint: "../escape" }),
      /identifier/i,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("BenchStore rejects tampered snapshot content and run filename identities", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bench-store-"));
  try {
    const store = new BenchStore(dir);
    await store.saveSkill(snapshot);
    const loaded = await store.getSkill(snapshot.fingerprint);
    loaded.files[0].contentBase64 = "dGFtcGVyZWQ=";
    await assert.rejects(store.saveSkill(loaded), /fingerprint/i);
    await store.saveRun(run);
    await writeFile(
      path.join(dir, "runs", "run-1.json"),
      JSON.stringify({ ...run, id: "other" }),
    );
    await assert.rejects(store.getRun("run-1"), /identifier/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
