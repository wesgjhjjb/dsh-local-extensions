import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPackage, runCompatibility } from '../index.js';
import { mkdtemp, mkdir, writeFile, rm, symlink, access } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

async function fixture(t, source, scripts = {}) {
  const root = await mkdtemp(fileURLToPath(new URL('./tmp-', import.meta.url)));
  t.after(() => rm(root, { recursive: true, force: true }));
  const pkg = join(root, 'package');
  await mkdir(pkg);
  await writeFile(join(pkg, 'package.json'), JSON.stringify({ name: 'compat-fixture', version: '1.2.3', type: 'module', exports: { import: './index.js' }, scripts }));
  await writeFile(join(pkg, 'index.js'), source);
  return { root, pkg, options: { packageSpec: pkg, allowExternalCodeExecution: true, allowLifecycleScripts: true, workRoot: join(root, 'runs'), timeoutMs: 10000 } };
}

test('real npm lifecycle installs, loads import-only exports, probes and uninstalls', async t => {
  const f = await fixture(t, 'export function add(a,b){ return a+b; }', { postinstall: 'node -e "console.log(123)"' });
  const info = await inspectPackage(f.pkg, { expectedVersion: '1.2.3' });
  assert.match(info.contentSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(info.lifecycleScripts, ['postinstall']);
  await assert.rejects(inspectPackage(f.pkg, { expectedVersion: '2.0.0' }));
  const report = await runCompatibility({ ...f.options, probe: { exportName: 'add', args: [2, 3] } });
  assert.equal(report.status, 'passed', JSON.stringify(report));
  assert.deepEqual(report.stages.map(s => s.status), Array(5).fill('passed'));
  assert.match(report.stages[3].stdout, /"result":5/);
  assert.equal(report.package.installedVersion, '1.2.3');
  assert.match(report.package.installedContentSha256, /^[a-f0-9]{64}$/);
  await assert.rejects(access(report.workspace));
});

test('read-only inspection rejects root and internal symlinks and fingerprints changes', async t => {
  const f = await fixture(t, 'export const x = 1;');
  const before = await inspectPackage(f.pkg);
  await writeFile(join(f.pkg, 'index.js'), 'export const x = 2;');
  assert.notEqual((await inspectPackage(f.pkg)).contentSha256, before.contentSha256);
  const linked = join(f.root, 'linked');
  await symlink(f.pkg, linked);
  await assert.rejects(inspectPackage(linked), /Symbolic/);
  await symlink(join(f.root, 'absent'), join(f.pkg, 'escape'));
  await assert.rejects(inspectPackage(f.pkg), /Symbolic/);
});

test('real load failure preserves independent uninstall evidence', async t => {
  const f = await fixture(t, 'throw new Error("broken entry");');
  const report = await runCompatibility(f.options);
  assert.equal(report.stages[1].status, 'passed');
  assert.equal(report.stages[2].status, 'failed');
  assert.match(report.stages[2].stderr, /broken entry/);
  assert.equal(report.stages[3].status, 'skipped');
  assert.equal(report.stages[4].status, 'passed');
});

test('functional false is a failure and output capture is bounded', async t => {
  const f = await fixture(t, 'export function check(){ console.log("x".repeat(100000)); return false; }');
  const report = await runCompatibility({ ...f.options, maxOutputBytes: 512, probe: { exportName: 'check' } });
  assert.equal(report.stages[3].status, 'failed');
  assert.equal(report.stages[3].outputTruncated, true);
  assert.ok(Buffer.byteLength(report.stages[3].stdout + report.stages[3].stderr) <= 512);
  assert.equal(report.stages[4].status, 'passed');
});

test('real hanging load times out and is removed', async t => {
  const f = await fixture(t, 'await new Promise(() => setInterval(() => {}, 100));');
  const report = await runCompatibility({ ...f.options, timeoutMs: 2500 });
  assert.equal(report.stages[2].status, 'timed_out', JSON.stringify(report));
  assert.equal(report.stages[4].status, 'passed');
  await assert.rejects(access(report.workspace));
});

test('real running install is cancelled with AbortSignal and cleanup still runs', async t => {
  const f = await fixture(t, 'export const x = 1;', { postinstall: 'node -e "setInterval(() => {}, 100)"' });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  t.after(() => clearTimeout(timer));
  const report = await runCompatibility({ ...f.options, signal: controller.signal });
  assert.equal(report.stages[1].status, 'cancelled', JSON.stringify(report));
  assert.equal(report.stages[4].status, 'passed');
  assert.equal(report.cleanup.status, 'passed');
});

test('default execution ignores lifecycle scripts and does not inherit Host secrets', async t => {
  const f = await fixture(t, 'export function check(){ return process.env.DSH_COMPAT_TEST_SECRET === undefined && process.env.HOME === process.cwd(); }', { postinstall: 'node -e "process.exit(9)"' });
  const previous = process.env.DSH_COMPAT_TEST_SECRET;
  process.env.DSH_COMPAT_TEST_SECRET = 'must-not-reach-child';
  t.after(() => { if (previous === undefined) delete process.env.DSH_COMPAT_TEST_SECRET; else process.env.DSH_COMPAT_TEST_SECRET = previous; });
  const { allowLifecycleScripts, ...options } = f.options;
  const report = await runCompatibility({ ...options, probe: { exportName: 'check' } });
  assert.equal(report.status, 'passed', JSON.stringify(report));
  assert.equal(report.lifecycleScriptsAllowed, false);
  assert.ok(report.stages[1].args.includes('--ignore-scripts'));
});

test('failed lifecycle installation is not mistaken for loaded functionality', async t => {
  const f = await fixture(t, 'export const x = 1;', { postinstall: 'node -e "process.exit(9)"' });
  const report = await runCompatibility(f.options);
  assert.equal(report.status, 'failed');
  assert.equal(report.stages[1].status, 'failed');
  assert.equal(report.stages[2].status, 'skipped');
  assert.equal(report.stages[4].status, 'passed');
  assert.equal(report.cleanup.status, 'passed');
});

test('filesystem permission denial is preserved and a pre-aborted run executes nothing', async t => {
  const f = await fixture(t, 'export const x = 1;');
  const blocked = await runCompatibility({ packageSpec: f.pkg, fs: { lstat: async () => { throw new Error('Agent scope denied'); } } });
  assert.equal(blocked.status, 'failed');
  assert.match(blocked.stages[0].error, /Agent scope denied/);
  assert.equal(blocked.workspace, undefined);
  const controller = new AbortController(); controller.abort();
  const report = await runCompatibility({ ...f.options, signal: controller.signal });
  assert.equal(report.status, 'cancelled');
  assert.equal(report.workspace, undefined);
});

test('registry inspection accepts only exact versions and execution needs explicit consent', async () => {
  assert.equal((await inspectPackage('example@1.2.3')).version, '1.2.3');
  for (const spec of ['example', 'example@latest', 'example@^1.0.0', 'https://example.test/a.tgz', 'example@1.2.3 --help']) {
    await assert.rejects(inspectPackage(spec));
  }
  const report = await runCompatibility({ packageSpec: 'example@1.2.3' });
  assert.equal(report.stages[0].status, 'passed');
  assert.equal(report.stages[1].status, 'skipped');
  assert.equal(report.isolation.osSandbox, false);
  assert.deepEqual(report.coverage, { loading: 'node-esm-import', dshActivation: 'not-tested', transitiveDependencies: 'not-locked' });
  assert.equal(report.environment.targetDshVersion, undefined);
  const targeted = await runCompatibility({ packageSpec: 'example@1.2.3', targetDshVersion: '0.9.0' });
  assert.deepEqual(targeted.environment.targetDshVersion, { version: '0.9.0', source: 'caller-supplied', verified: false });
  await assert.rejects(runCompatibility({ packageSpec: 'example@1.2.3', targetDshVersion: true }), /targetDshVersion/);
  assert.equal(report.status, 'not_executed');
});
