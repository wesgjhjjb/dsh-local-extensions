import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectSkill } from "../lib/importer.js";

test("inspectSkill snapshots regular files deterministically without executing scripts", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "skill-bench-"));
  try {
    await mkdir(path.join(root, "scripts"));
    await writeFile(
      path.join(root, "SKILL.md"),
      "---\nname: Example\ndescription: A sample\n---\nDo the task.\nSee [guide](guide.md).\nRun scripts/check.sh\n",
    );
    await writeFile(path.join(root, "guide.md"), "Guide text");
    await writeFile(path.join(root, "scripts", "check.sh"), "echo unsafe");
    const snapshot = await inspectSkill(root);
    assert.equal(snapshot.name, "Example");
    assert.equal(snapshot.description, "A sample");
    assert.equal(snapshot.files.length, 3);
    assert.deepEqual(
      snapshot.files.map((file) => file.path),
      ["SKILL.md", "guide.md", "scripts/check.sh"],
    );
    assert.equal(
      snapshot.body,
      "Do the task.\nSee [guide](guide.md).\nRun scripts/check.sh",
    );
    assert.equal(snapshot.supported, false);
    assert.ok(
      snapshot.findings.some(
        (finding) => finding.code === "script_not_executed",
      ),
    );
    assert.ok(
      snapshot.files.every((file) => file.contentBase64 && file.sha256),
    );
    assert.equal((await inspectSkill(root)).fingerprint, snapshot.fingerprint);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("inspectSkill reports missing local references and rejects symbolic links", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "skill-bench-"));
  try {
    await writeFile(
      path.join(root, "SKILL.md"),
      "---\nname: Links\ndescription: test\n---\nRead [missing](missing.md).\n",
    );
    await symlink(path.join(root, "SKILL.md"), path.join(root, "alias.md"));
    await assert.rejects(inspectSkill(root), /symbolic link/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("inspectSkill records unsupported missing local references", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "skill-bench-"));
  try {
    await writeFile(
      path.join(root, "SKILL.md"),
      "---\nname: Missing\ndescription: test\n---\nRead [missing](missing.md).\n",
    );
    const snapshot = await inspectSkill(root);
    assert.ok(
      snapshot.findings.some(
        (finding) => finding.code === "missing_local_reference",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("inspectSkill rejects an absent SKILL.md", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "skill-bench-"));
  try {
    await assert.rejects(inspectSkill(root), /SKILL\.md/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
