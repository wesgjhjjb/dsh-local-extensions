import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildExtensionAudit} from './extension-audit.js';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'extension-audit-host-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const plugin = join(root, 'plugin');
  const skills = join(root, 'skills');
  await mkdir(plugin);
  await mkdir(join(skills, 'sample-skill'), {recursive: true});
  await writeFile(join(plugin, 'package.json'), JSON.stringify({name: 'sample-plugin', version: '1.2.3', scripts: {postinstall: 'echo test'}}));
  await writeFile(join(plugin, 'index.js'), 'export const ok = true;\n');
  await writeFile(join(skills, 'sample-skill', 'SKILL.md'), '---\nname: sample-skill\ndescription: Synthetic test skill\n---\nBODY_SENTINEL\n');
  return {root, plugin, skills};
}

function context({root, agent = true, deny = false, runtimeComplete = true} = {}) {
  const reads = [];
  const tools = new Map();
  const fs = {
    processPathFromHostPath: path => path,
    processPath: target => target.path,
    resolve: async path => ({path, displayPath: path}),
    contains: (parent, child) => child.path === parent.path || child.path.startsWith(parent.path + '/'),
    stat: async target => {
      const stat = await (await import('node:fs/promises')).stat(target.path);
      return {type: stat.isDirectory() ? 'directory' : stat.isFile() ? 'file' : 'other'};
    },
  listDir: async target => Promise.all((await (await import('node:fs/promises')).readdir(target.path, {withFileTypes: true})).map(async entry => {const raw=join(target.path,entry.name);const resolved=await (await import('node:fs/promises')).realpath(raw);const stat=await (await import('node:fs/promises')).stat(raw);return{name:entry.name,type:stat.isDirectory()?'directory':stat.isFile()?'file':'other',target:{path:resolved,displayPath:resolved}};})),
    readText: async target => {
      reads.push(target.path);
      if (deny) throw new Error('private absolute path and BODY_SENTINEL');
      return (await import('node:fs/promises')).readFile(target.path, 'utf8');
    },
    readBytes: async (target, _signal, maxBytes) => {
      reads.push(target.path);
      if (deny) throw new Error('private absolute path and BODY_SENTINEL');
      const bytes = await (await import('node:fs/promises')).readFile(target.path);
      if (bytes.length > maxBytes) throw new Error('read limit exceeded');
      return bytes;
    },
  };
  const callingAgent = {id: 'agent-under-test', ctx: {get: key => key === 'fs' ? fs : undefined}};
  const registry = {
    snapshot: async options => ({complete: runtimeComplete, skills: [{name: 'sample-skill', path: join(root, 'skills/sample-skill/SKILL.md'), provider: 'filesystem', invocation: {modelInvocable: true, userInvocable: true}}]}),
    get: async name => ({name, path: join(root, 'skills/sample-skill/SKILL.md'), provider: 'filesystem'}),
  };
  const presets = {serviceFor: (_agent, name) => name === 'workingDirectory' ? {ensure: async () => root} : name === 'skills' ? registry : undefined};
  const ctx = {
    get: key => key === 'agentPresets' ? presets : undefined,
    tools: {register: tool => {tools.set(tool.name, tool); return () => tools.delete(tool.name);}},
    effect: action => action(),
    provide() {},
  };
  return {ctx, exec: agent ? {agent: callingAgent} : {}, tools, reads};
}

test('authorized package inspection and current Agent Skill probe produce a redacted aggregate report', async t => {
  const f = await fixture(t);
  const h = context({root: f.root});
  const result = await buildExtensionAudit({ctx: h.ctx, config: {auditRoots: [f.root]}, args: {directory: f.plugin, skillRoot: f.skills, probeName: 'sample-skill'}, exec: h.exec});
  assert.equal(result.json.status, 'complete', JSON.stringify(result.json));
  assert.equal(result.json.packageInspection.name, 'sample-plugin');
  assert.equal(result.json.skillRuntime.view, 'calling-agent', JSON.stringify(result.json.skillRuntime));
  assert.equal(result.json.skillRuntime.probe.status, 'loadable');
  assert.equal(result.markdown.includes('BODY_SENTINEL'), false);
  assert.equal(JSON.stringify(result).includes(f.root), false);
  assert.ok(h.reads.length > 0);
});

test('Agent filesystem denial does not fall back to Node filesystem or expose error text', async t => {
  const f = await fixture(t);
  const h = context({root: f.root, deny: true});
  const result = await buildExtensionAudit({ctx: h.ctx, config: {auditRoots: [f.root]}, args: {directory: f.plugin, skillRoot: f.skills}, exec: h.exec});
  assert.equal(result.json.packageInspection.status, 'unavailable');
  assert.equal(result.json.skillRuntime.status, 'partial');
  assert.equal(JSON.stringify(result).includes(f.root), false);
  assert.equal(JSON.stringify(result).includes('BODY_SENTINEL'), false);
  assert.equal(JSON.stringify(result).includes('private absolute path'), false);
});

test('directories outside auditRoots and non-Agent runtime are never reported as complete', async t => {
  const f = await fixture(t);
  const h = context({root: f.root, agent: false});
  const result = await buildExtensionAudit({ctx: h.ctx, config: {auditRoots: []}, args: {directory: f.plugin, skillRoot: f.skills}, exec: h.exec});
  assert.equal(result.json.packageInspection.status, 'unavailable');
  assert.equal(result.json.skillRuntime.view, 'unavailable');
  assert.equal(result.json.status, 'unavailable');
});

test('filesystem adapter setup errors become a fixed unavailable report', async () => {
  const agent = {id: 'missing-fs'};
      const ctx = {get: () => undefined};
  const report = await buildExtensionAudit({ctx, config: {auditRoots: []}, args: {directory: '/secret/path', skillRoot: '/secret/skills'}, exec: {agent}});
  assert.equal(report.json.packageInspection.status, 'unavailable');
  assert.equal(report.json.skillRuntime.status, 'unavailable');
  assert.equal(JSON.stringify(report).includes('/secret'), false);
    assert.equal(JSON.stringify(report).includes('Local Agent filesystem unavailable'), false);
});


test('Skill-root symlink to outside auditRoots is rejected by the Agent filesystem adapter', async t => {
  const f = await fixture(t);
  const outside = await mkdtemp(join(tmpdir(), 'outside-skill-root-'));
  t.after(() => rm(outside, {recursive: true, force: true}));
  await mkdir(join(outside, 'outside-skill'));
  await writeFile(join(outside, 'outside-skill', 'SKILL.md'), '---\nname: outside-skill\ndescription: outside\n---\nOUTSIDE_SENTINEL\n');
  await (await import('node:fs/promises')).symlink(outside, join(f.skills, 'escaped'));
  const h = context({root: f.root});
  const result = await buildExtensionAudit({ctx: h.ctx, config: {auditRoots: [f.plugin, f.skills]}, args: {directory: f.plugin, skillRoot: f.skills, probeName: 'outside-skill'}, exec: h.exec});
  assert.equal(result.json.skillRuntime.status, 'partial');
  assert.equal(JSON.stringify(result).includes('OUTSIDE_SENTINEL'), false);
  assert.equal(h.reads.some(path => path.startsWith(outside)), false);
});
test('incomplete runtime snapshot stays partial even with a loadable probe', async t => {
  const f = await fixture(t);
  const h = context({root: f.root, runtimeComplete: false});
  const result = await buildExtensionAudit({ctx: h.ctx, config: {auditRoots: [f.root]}, args: {directory: f.plugin, skillRoot: f.skills, probeName: 'sample-skill'}, exec: h.exec});
  assert.equal(result.json.skillRuntime.status, 'partial');
  assert.equal(result.json.status, 'partial');
});

async function auditFixture(t) {
  const f = await fixture(t);
  const h = context({root: f.root});
  const options = {ctx: h.ctx, config: {auditRoots: [f.root]}, args: {directory: f.plugin, skillRoot: f.skills, probeName: 'sample-skill'}, exec: h.exec};
  return {f, h, options, fs: h.exec.agent.ctx.get('fs')};
}

test('Host mapping translates provider paths and requires fs.contains for both stages', async t => {
  const {h, options, fs} = await auditFixture(t);
  fs.processPathFromHostPath = path => '/provider' + path;
  fs.resolve = async path => ({path: path.replace(/^\/provider/, ''), displayPath: path});
  assert.equal((await buildExtensionAudit(options)).json.status, 'complete');
  h.reads.length = 0;
  fs.contains = () => false;
  const denied = await buildExtensionAudit(options);
  assert.equal(denied.json.status, 'unavailable');
  assert.equal(h.reads.length, 0);
});

test('unverified Host mapping and noncanonical aliases cannot read content', async t => {
  const {f, h, options, fs} = await auditFixture(t);
  fs.processPathFromHostPath = () => undefined;
  assert.equal((await buildExtensionAudit(options)).json.status, 'unavailable');
  assert.equal(h.reads.length, 0);
  fs.processPathFromHostPath = path => path;
  fs.resolve = async () => ({path: f.root, displayPath: f.root});
  assert.equal((await buildExtensionAudit(options)).json.status, 'unavailable');
  assert.equal(h.reads.length, 0);
});

test('permissive provider containment cannot authorize a symlink escaping the canonical root', async t => {
  const {f, h, options, fs} = await auditFixture(t);
  const outside = await mkdtemp(join(tmpdir(), 'extension-outside-'));
  t.after(() => rm(outside, {recursive: true, force: true}));
  await mkdir(join(outside, 'escaped'));
  await writeFile(join(outside, 'escaped', 'SKILL.md'), '---\nname: escaped\ndescription: escaped\n---\nOUTSIDE_SENTINEL');
  await (await import('node:fs/promises')).symlink(outside, join(f.skills, 'link'));
  fs.contains = () => true;
  const result = await buildExtensionAudit(options);
  assert.notEqual(result.json.skillRuntime.status, 'complete');
  assert.equal(h.reads.some(path => path.startsWith(outside)), false);
});

test('cancellation interrupts a provider that ignores its signal without leaking the abort reason', async t => {
  const {options, fs} = await auditFixture(t);
  const controller = new AbortController();
  let entered;
  const started = new Promise(resolve => { entered = resolve; });
  fs.resolve = (_path, {signal}) => { assert.ok(signal); entered(); return new Promise(() => {}); };
  const pending = buildExtensionAudit({...options, exec: {...options.exec, signal: controller.signal}});
  const rejected = assert.rejects(pending, error => error.name === 'AbortError' && error.message === 'Extension audit cancelled');
  await started;
  controller.abort(new Error('SECRET_PROVIDER_REASON'));
  await rejected;
});

test('15 second deadline interrupts an unresponsive provider with a fixed timeout error', async t => {
  const {options, fs} = await auditFixture(t);
  t.mock.timers.enable({apis: ['setTimeout']});
  let entered;
  const started = new Promise(resolve => { entered = resolve; });
  fs.resolve = () => { entered(); return new Promise(() => {}); };
  const pending = buildExtensionAudit(options);
  const rejected = assert.rejects(pending, error => error.name === 'TimeoutError' && error.message === 'Extension audit timed out');
  await started;
  t.mock.timers.tick(15000);
  await rejected;
});

test('registered aggregate tool executes through the same Host seam and unregisters', async t => {
  const {h, options} = await auditFixture(t);
  const disposers = [];
  h.ctx.effect = effect => disposers.push(effect());
  const {apply} = await import('./index.js');
  await apply(h.ctx, options.config);
  const tool = h.tools.get('ecosystem_extension_audit_report');
  assert.ok(tool);
  const result = await tool.execute(options.args, options.exec);
  assert.equal(result.json.status, 'complete');
  for (const dispose of disposers) dispose();
  assert.equal(h.tools.has(tool.name), false);
});
