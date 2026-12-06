import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readCaseSuite } from "../lib/case-suite.js";

async function temporarySuite(t, contents) {
  const root = await mkdtemp(path.join(tmpdir(), "skill-bench-cases-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, "cases.json");
  await writeFile(file, contents);
  return file;
}

test("readCaseSuite preserves a valid suite and its provenance", async (t) => {
  const suite = {
    title: "Review",
    baseSystem: "Return JSON",
    provenance: { source: "fixture", demo: false },
    cases: [
      {
        id: "one",
        title: "One",
        instruction: "Extract",
        input: "x",
        expected: { value: 1 },
      },
    ],
  };
  const file = await temporarySuite(t, JSON.stringify(suite));
  assert.deepEqual(await readCaseSuite(file), suite);
});

test("readCaseSuite rejects duplicate case IDs before a plan can be frozen", async (t) => {
  const item = {
    id: "one",
    instruction: "Extract",
    input: "x",
    expected: null,
  };
  const file = await temporarySuite(t, JSON.stringify({ cases: [item, item] }));
  await assert.rejects(readCaseSuite(file), /唯一|重复/);
});

test("readCaseSuite rejects malformed and oversized suites", async (t) => {
  const malformed = await temporarySuite(
    t,
    JSON.stringify({
      cases: [{ id: "one", instruction: "Extract", input: 1, expected: null }],
    }),
  );
  await assert.rejects(readCaseSuite(malformed), /用例|input|输入/i);
  const oversized = await temporarySuite(
    t,
    JSON.stringify({
      cases: [{ id: "one", instruction: "x", input: "x", expected: "x" }],
      padding: "x".repeat(256 * 1024),
    }),
  );
  await assert.rejects(readCaseSuite(oversized), /256|超限|超过/);
});
test("readCaseSuite rejects a symbolic-link input file", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "skill-bench-cases-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const target = path.join(root, "target.json");
  const alias = path.join(root, "alias.json");
  await writeFile(
    target,
    JSON.stringify({
      cases: [
        { id: "one", instruction: "Extract", input: "x", expected: null },
      ],
    }),
  );
  await symlink(target, alias);
  await assert.rejects(readCaseSuite(alias), /symbolic link|symlink|ELOOP/i);
});

test("readCaseSuite rejects numbers that cannot survive JSON round-trip", async (t) => {
  const file = await temporarySuite(
    t,
    '{"cases":[{"id":"one","instruction":"return the value","input":"x","expected":1e400}]}',
  );
  await assert.rejects(readCaseSuite(file), /JSON numbers must be finite/i);
});
