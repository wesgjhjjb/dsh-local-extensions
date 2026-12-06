import {
  mkdir,
  readFile,
  readdir,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { renderMarkdown } from "./report.js";

const validId = (value) =>
  typeof value === "string" &&
  /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value) &&
  value !== "." &&
  value !== "..";
const encode = (value) => `${JSON.stringify(value, null, 2)}\n`;
const skillFingerprint = (skill) =>
  createHash("sha256")
    .update(
      (skill.files ?? [])
        .slice()
        .sort((a, b) => a.path.localeCompare(b.path))
        .map(
          (file) =>
            `${file.path}\0${Buffer.from(file.contentBase64, "base64").toString("hex")}`,
        )
        .join("\n"),
    )
    .digest("hex");

export class BenchStore {
  constructor(dataDir) {
    this.dataDir = path.resolve(dataDir);
    this.skillsDir = path.join(this.dataDir, "skills");
    this.runsDir = path.join(this.dataDir, "runs");
    this.settingsPath = path.join(this.dataDir, "settings.json");
  }
  async #atomicWrite(filePath, contents) {
    await mkdir(path.dirname(filePath), { recursive: true });
    const temporary = `${filePath}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, contents, { flag: "wx", mode: 0o600 });
      await rename(temporary, filePath);
    } finally {
      try {
        await unlink(temporary);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  }
  #path(dir, id) {
    if (!validId(id)) throw new TypeError("Invalid identifier");
    return path.join(dir, `${id}.json`);
  }
  #validateSkill(skill, expected) {
    if (
      !skill ||
      skill.fingerprint !== expected ||
      !/^[a-f0-9]{64}$/.test(skill.fingerprint) ||
      skillFingerprint(skill) !== skill.fingerprint
    )
      throw new Error("Skill snapshot fingerprint mismatch");
  }
  #validateRun(run, expected) {
    if (!run || run.id !== expected) throw new Error("Run identifier mismatch");
  }
  async saveSkill(skill) {
    this.#path(this.skillsDir, skill?.fingerprint);
    this.#validateSkill(skill, skill?.fingerprint);
    await this.#atomicWrite(
      this.#path(this.skillsDir, skill.fingerprint),
      encode(skill),
    );
    return skill;
  }
  async getSkill(fingerprint) {
    const skill = JSON.parse(
      await readFile(this.#path(this.skillsDir, fingerprint), "utf8"),
    );
    this.#validateSkill(skill, fingerprint);
    return skill;
  }
  async listSkills() {
    return this.#list(this.skillsDir, "skill");
  }
  async saveRun(run) {
    this.#validateRun(run, run?.id);
    const value = {
      ...run,
      markdown: run.markdown ?? run.reportMarkdown ?? renderMarkdown(run),
    };
    await this.#atomicWrite(this.#path(this.runsDir, run.id), encode(value));
    return value;
  }
  async getRun(id) {
    const file = this.#path(this.runsDir, id);
    const run = JSON.parse(await readFile(file, "utf8"));
    this.#validateRun(run, id);
    if (run.status === "running") {
      run.status = "interrupted";
      run.stopReason = "process_interrupted";
      run.endedAt ??= new Date().toISOString();
      await this.#atomicWrite(file, encode(run));
    }
    return run;
  }
  async listRuns() {
    return this.#list(this.runsDir, "run");
  }
  async saveSettings(settings) {
    await this.#atomicWrite(this.settingsPath, encode(settings));
    return settings;
  }
  async getSettings() {
    try {
      return JSON.parse(await readFile(this.settingsPath, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return {};
      throw error;
    }
  }
  async #list(dir, kind) {
    let names;
    try {
      names = await readdir(dir);
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
    const rows = [];
    for (const name of names.filter((name) => name.endsWith(".json")).sort()) {
      const id = name.slice(0, -5);
      if (!validId(id)) continue;
      const value = JSON.parse(await readFile(path.join(dir, name), "utf8"));
      if (kind === "skill") this.#validateSkill(value, id);
      else this.#validateRun(value, id);
      rows.push(value.status === "running" ? await this.getRun(id) : value);
    }
    return rows;
  }
}
