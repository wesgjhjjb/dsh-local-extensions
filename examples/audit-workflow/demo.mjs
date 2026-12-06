import assert from 'node:assert/strict';
import {readFile, readdir, realpath, stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {isAbsolute, join, relative, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import * as auditPlugin from '../../plugins/cordis/local-dsh-ecosystem-engineering/host/index.js';

const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 1 && args[0] === '--markdown'), 'Usage: demo.mjs [--markdown]');
const root = await realpath(fileURLToPath(new URL('./fixture/', import.meta.url)));
const directory = join(root, 'package');
const skillRoot = join(root, 'skills');
const probeName = 'audit-fixture-skill';
const toolName = 'ecosystem_extension_audit_report';

// Use the same installed packages as the bundle, with no second dependency tree.
const require = createRequire(new URL('../../plugins/cordis/local-dsh-ecosystem-engineering/package.json', import.meta.url));
const load = name => import(pathToFileURL(require.resolve(`@deepseek-ai/${name}`)));
const [{Context}, {default: Tools}, {default: Skills}, skillProvider] = await Promise.all(
  ['cordis', 'dsh-tools', 'dsh-skill', 'dsh-skill-filesystem'].map(load),
);

function inside(parent, child) {
  const suffix = relative(parent, child);
  return suffix !== '..' && !suffix.startsWith('..' + sep) && !isAbsolute(suffix);
}

// Only the calling Agent's read-only filesystem and preset selection are fixtures.
async function targetFor(path) {
  assert.ok(isAbsolute(path) && inside(root, path), 'outside fixture');
  const canonical = await realpath(path);
  assert.ok(inside(root, canonical) && canonical === path, 'fixture aliases are not supported');
  return {path: canonical, displayPath: canonical};
}
const fs = {
  resolve: targetFor,
  contains: (parent, child) => inside(parent.path, child.path),
  processPathFromHostPath: path => inside(root, path) ? path : undefined,
  processPath: target => target.path,
  async stat(target) {
    const info = await stat((await targetFor(target.path)).path);
    return {type: info.isDirectory() ? 'directory' : info.isFile() ? 'file' : 'other'};
  },
  async listDir(target) {
    const names = await readdir((await targetFor(target.path)).path);
    return Promise.all(names.map(async name => {
      const child = await targetFor(join(target.path, name));
      return {name, target: child, ...await fs.stat(child)};
    }));
  },
  async readBytes(target, signal, maxBytes) {
    const path = (await targetFor(target.path)).path;
    assert.ok((await stat(path)).size <= maxBytes, 'fixture read too large');
    const bytes = await readFile(path, {signal});
    assert.ok(bytes.length <= maxBytes, 'fixture read too large');
    return bytes;
  },
  async readText(target, signal) { return (await fs.readBytes(target, signal, 1024 * 1024)).toString('utf8'); },
};

const ctx = new Context();
const agent = {id: 'audit-fixture-agent', ctx};
const cwd = {ensure: async () => root};
ctx.provide('fs', fs);
ctx.provide('systemPrompt', {tools: () => () => {}});
ctx.provide('agentPresets', {serviceFor(caller, name) {
  assert.equal(caller, agent);
  if (name === 'workingDirectory') return cwd;
  if (name === 'skills') return ctx.skills;
}});
const fibers = [];
try {
  fibers.push(ctx.plugin(Tools), ctx.plugin(Skills));
  await new Promise(resolve => ctx.inject(['tools', 'skills'], () => resolve()));
  fibers.push(ctx.plugin(skillProvider, {includeDefaultRoots: false, customSkillDirs: [skillRoot], watch: false}));
  fibers.push(ctx.plugin(auditPlugin, {auditRoots: [directory, skillRoot], gitlab: {enabled: false}}));
  await new Promise(resolve => ctx.inject(['ecosystemSkillDiagnostics'], () => resolve()));
  const tool = ctx.tools.executable(toolName, agent);
  assert.ok(tool, 'audit tool is not registered for fixture agent');
  const {json, markdown} = await tool.execute({directory, skillRoot, probeName}, {agent});

  assert.equal(json.status, 'complete');
  const pkg = json.packageInspection;
  assert.equal(pkg.status, 'passed');
  assert.equal(pkg.name, 'audit-fixture-plugin');
  assert.equal(pkg.version, '1.0.0');
  assert.equal(pkg.fileCount, 2);
  for (const hash of [pkg.contentSha256, pkg.manifestSha256]) assert.match(hash, /^[a-f0-9]{64}$/);
  const runtime = json.skillRuntime;
  assert.equal(runtime.view, 'calling-agent');
  assert.equal(runtime.status, 'complete');
  assert.equal(runtime.runtimeComplete, true);
  assert.equal(runtime.diskComplete, true);
  assert.equal(runtime.truncated, false);
  assert.equal(runtime.warningCount, 0);
  assert.equal(runtime.total, 1);
  assert.deepEqual(runtime.entries, [{name: probeName, status: 'user-only', invocation: {modelInvocable: false, userInvocable: true}}]);
  assert.deepEqual(runtime.probe, {status: 'loadable', name: probeName});
  assert.match(markdown, /Probe audit-fixture-skill: loadable/);
  for (const output of [JSON.stringify(json), markdown]) {
    for (const forbidden of [root, 'SKILL.md', 'FIXTURE_PRIVATE_BODY_CANARY', 'The audit fixture must never be executed']) {
      assert.ok(!output.includes(forbidden), 'raw fixture path or content in report');
    }
  }
  const note = 'Synthetic fixture; not production Profile validation.';
  console.log(args.length ? `> ${note}\n\n${markdown.trimEnd()}` : JSON.stringify({fixture: true, note, ...json}, null, 2));
} finally {
  for (const fiber of fibers.reverse()) await fiber.dispose();
}
