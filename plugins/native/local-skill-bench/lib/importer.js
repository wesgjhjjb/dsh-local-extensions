import { createHash } from "node:crypto";
import { lstat, open, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import { constants } from "node:fs";
import YAML from "yaml";

const MAX_FILES = 500;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_DEPTH = 32;
const SCRIPT =
  /(?:^|\s)(?:\w[\w./-]*\.(?:sh|bash|py|js|mjs|cjs|ts)|scripts?\/[^\s]+)/im;

async function readBounded(file, remaining) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) throw new Error(`Special file is not allowed: ${file}`);
    if (stat.size > remaining)
      throw new Error("Skill snapshot exceeds file or byte limit");
    const buffer = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(
        buffer,
        offset,
        buffer.length - offset,
        offset,
      );
      if (!bytesRead) break;
      offset += bytesRead;
    }
    return buffer;
  } finally {
    await handle.close();
  }
}

export async function inspectSkill(sourcePath) {
  const requested = path.resolve(sourcePath);
  const absolute = await realpath(requested);
  const files = [];
  let totalBytes = 0;
  async function walk(dir, depth) {
    if (depth > MAX_DEPTH)
      throw new Error("Skill directory exceeds maximum depth");
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const statPath = await lstat(full);
      if (statPath.isSymbolicLink())
        throw new Error(
          `Symbolic link is not allowed: ${path.relative(absolute, full)}`,
        );
      if (statPath.isDirectory()) await walk(full, depth + 1);
      else if (statPath.isFile()) {
        if (files.length >= MAX_FILES)
          throw new Error("Skill snapshot exceeds file or byte limit");
        const bytes = await readBounded(full, MAX_BYTES - totalBytes);
        totalBytes += bytes.length;
        const relative = path
          .relative(absolute, full)
          .split(path.sep)
          .join("/");
        files.push({
          path: relative,
          bytes: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
          contentBase64: bytes.toString("base64"),
          raw: bytes.toString("utf8"),
        });
      } else
        throw new Error(
          `Special file is not allowed: ${path.relative(absolute, full)}`,
        );
    }
  }
  await walk(absolute, 0);
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const entry = files.find((file) => file.path === "SKILL.md");
  if (!entry) throw new Error("Skill directory must contain SKILL.md");
  const match = entry.raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  if (!match) throw new Error("SKILL.md must contain YAML frontmatter");
  const metadata = YAML.parse(match[1]);
  if (
    !metadata ||
    typeof metadata.name !== "string" ||
    typeof metadata.description !== "string"
  )
    throw new Error("Frontmatter requires name and description");
  const body = entry.raw.slice(match[0].length).trimEnd();
  const findings = [];
  for (const file of files) delete file.raw;
  const allText = [
    body,
    ...files.map((file) =>
      Buffer.from(file.contentBase64, "base64").toString("utf8"),
    ),
  ].join("\n");
  for (const ref of [...allText.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)].map(
    (m) => m[1],
  )) {
    if (/^(?:https?:|mailto:|#)/i.test(ref)) continue;
    const target = path.posix.normalize(path.posix.join(".", ref));
    if (target.startsWith("../") || !files.some((file) => file.path === target))
      findings.push({
        level: "warning",
        code: "missing_local_reference",
        message: `Missing local reference: ${ref}`,
      });
  }
  if (SCRIPT.test(allText))
    findings.push({
      level: "warning",
      code: "script_not_executed",
      message:
        "Script requirements are unsupported; included files are never executed.",
    });
  if (
    /\b(?:run|execute|invoke)\s+(?:the\s+)?(?:shell|command|script|tool)|\buse\s+(?:a\s+)?tool\b/i.test(
      body,
    )
  )
    findings.push({
      level: "warning",
      code: "unsupported_requirement",
      message:
        "Tool or executable requirements are unsupported by text-only evaluation.",
    });
  const digestInput = files
    .map(
      (file) =>
        `${file.path}\0${Buffer.from(file.contentBase64, "base64").toString("hex")}`,
    )
    .join("\n");
  return {
    name: metadata.name,
    description: metadata.description,
    fingerprint: createHash("sha256").update(digestInput).digest("hex"),
    body,
    files,
    findings,
    supported: !findings.some(
      (f) =>
        f.code === "script_not_executed" ||
        f.code === "unsupported_requirement",
    ),
    sourcePath: absolute,
    realSourcePath: absolute,
  };
}
