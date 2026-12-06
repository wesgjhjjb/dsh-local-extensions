import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTestKit } from '../../scripts/kit.cjs';
const { createTestHost } = loadTestKit();
import * as plugin from '../lib/index.js';

const dir = new URL('..', import.meta.url).pathname;
const encoder = new TextEncoder();

const lockText = JSON.stringify({
  name: 'demo',
  lockfileVersion: 3,
  packages: {
    '': { name: 'demo', version: '1.0.0' },
    'node_modules/left-pad': { version: '1.0.0' },
    'node_modules/a/node_modules/left-pad': { version: '2.0.0' },
  },
});

const barePluginText = JSON.stringify({ name: '@acme/bare', version: '0.1.0', dsh: {} });

/**
 * The kit's mock host has no byte delivery: readPickedFile throws by design.
 * Stand in for the production bridge so the handle path can be exercised.
 */
const serveBytes = (host, byHandle) => {
  const calls = [];
  host.dshGo.readPickedFile = async (handle) => {
    calls.push(handle);
    if (!(handle in byHandle)) throw new Error('unknown handle ' + handle);
    return byHandle[handle];
  };
  return calls;
};

const makeHost = (caps = {}) => {
  const host = createTestHost({ dir, caps: { features: ['files'], ...caps } });
  plugin.apply(host.ctx);
  return host;
};

const pickValue = (files) => ({ status: 'selected', files });

test('the plugin declares only the manifest-audit surfaces', () => {
  const host = makeHost();
  const row = host.contributions();
  assert.equal(row.state, 'ok', JSON.stringify(row.issues));
  assert.equal((row.contributes['composer.tools'] ?? []).length, 1);
  assert.equal((row.contributes.panels ?? []).length, 1);
  assert.equal((row.contributes['composer.actions'] ?? []).length, 0);
  assert.equal((row.contributes['message.actions'] ?? []).length, 0);
  assert.equal((row.contributes['session.actions'] ?? []).length, 0);
  assert.equal(row.native, true);
});

test('the panel renders before a file is chosen and explains the read-only scope', async () => {
  const host = makeHost();
  const { view } = await host.view('manifests', { sessionId: 's1' });
  const json = JSON.stringify(view);
  assert.match(json, /清单诊断/);
  assert.match(json, /选择清单/);
  assert.match(json, /不安装、不加载、不执行插件/);
  assert.match(json, /不代表运行时健康/);
  assert.equal(view.type, 'stack');
});

test('an app without the files capability is told so instead of shown a dead button', async () => {
  const host = createTestHost({ dir, caps: { features: [] } });
  plugin.apply(host.ctx);
  const { view } = await host.view('manifests', { sessionId: 's1' });
  const json = JSON.stringify(view);
  assert.match(json, /不支持选择文件/);
  assert.doesNotMatch(json, /选择清单/);
});

test('pick returns the kit picker effect, not a disk read', async () => {
  const host = makeHost();
  const result = await host.invoke('manifests', {
    action: 'pick',
    scope: { sessionId: 's1' },
    userGesture: true,
  });
  assert.deepEqual(result.effects, [{ type: 'pickFile', action: 'analyzed', maxFiles: 4 }]);
  assert.equal(result.issues.filter((i) => i.violation).length, 0);
});

test('the callback reads bytes through readPickedFile(handle) and never file.text', async () => {
  const host = makeHost();
  const calls = serveBytes(host, {
    'h-lock': encoder.encode(lockText),
    'h-manifest': encoder.encode(barePluginText),
  });

  // A decoy text field proves the plugin does not shortcut on it.
  const result = await host.invoke('manifests', {
    action: 'analyzed',
    scope: { sessionId: 's1' },
    value: pickValue([
      { handle: 'h-lock', name: 'package-lock.json', bytes: lockText.length, mediaType: 'application/json', access: 'copy', text: 'IGNORED' },
      { handle: 'h-manifest', name: 'package.json', bytes: barePluginText.length, mediaType: 'application/json', access: 'copy' },
    ]),
  });

  assert.deepEqual(calls, ['h-lock', 'h-manifest'], 'each handle must be read once, in order');
  const report = result.effects.find((e) => e.type === 'patch').data.report;
  assert.equal(report.counts.documents, 2, 'both documents must come from decoded bytes');
  const ids = report.risks.map((r) => r.id);
  assert.ok(ids.includes('duplicate-package'), JSON.stringify(ids));
  assert.ok(ids.includes('missing-compatibility-field'), JSON.stringify(ids));
});

test('a handle that cannot be read is reported, not silently dropped', async () => {
  const host = makeHost();
  serveBytes(host, { 'h-good': encoder.encode(barePluginText) });

  const result = await host.invoke('manifests', {
    action: 'analyzed',
    scope: { sessionId: 's1' },
    value: pickValue([
      { handle: 'h-good', name: 'package.json', bytes: 10 },
      { handle: 'h-missing', name: 'gone.json', bytes: 10 },
    ]),
  });

  const report = result.effects.find((e) => e.type === 'patch').data.report;
  assert.equal(report.counts.documents, 1);
  assert.ok(report.unknowns.some((u) => u.kind === 'unreadable'), JSON.stringify(report.unknowns));
});

test('a file over the byte limit is skipped with a stated reason', async () => {
  const host = makeHost();
  const calls = serveBytes(host, {});
  const result = await host.invoke('manifests', {
    action: 'analyzed',
    scope: { sessionId: 's1' },
    value: pickValue([{ handle: 'h-big', name: 'huge.json', bytes: 8 * 1024 * 1024 }]),
  });
  assert.deepEqual(calls, [], 'an oversized file must not be read at all');
  const report = result.effects.find((e) => e.type === 'patch').data.report;
  assert.ok(report.unknowns.some((u) => u.kind === 'too-large'));
});

test('cancelled and error states are visible and patch nothing', async () => {
  const host = makeHost();
  const cancelled = await host.invoke('manifests', {
    action: 'analyzed', scope: { sessionId: 's1' }, value: { status: 'cancelled' },
  });
  assert.equal(cancelled.effects.find((e) => e.type === 'patch'), undefined);
  assert.match(JSON.stringify(cancelled.effects), /取消/);

  const errored = await host.invoke('manifests', {
    action: 'analyzed', scope: { sessionId: 's1' }, value: { status: 'error' },
  });
  assert.equal(errored.effects.find((e) => e.type === 'patch'), undefined);
  assert.match(JSON.stringify(errored.effects), /失败/);
});

test('an empty file list says nothing was selected', async () => {
  const host = makeHost();
  const result = await host.invoke('manifests', {
    action: 'analyzed', scope: { sessionId: 's1' }, value: pickValue([]),
  });
  assert.match(JSON.stringify(result.effects), /没有选中文件/);
});

test('unreadable bytes produce a report stating no data was read', async () => {
  const host = makeHost();
  serveBytes(host, { 'h-bad': encoder.encode('{ not json') });
  const result = await host.invoke('manifests', {
    action: 'analyzed',
    scope: { sessionId: 's1' },
    value: pickValue([{ handle: 'h-bad', name: 'x.json', bytes: 11 }]),
  });
  const report = result.effects.find((e) => e.type === 'patch').data.report;
  assert.equal(report.counts.documents, 0);
  assert.equal(report.risks.length, 0);
  assert.equal(report.unknowns[0].kind, 'malformed');
});

test('the panel view binds to data, so a patched report is what the user sees', async () => {
  const host = makeHost();
  const { view } = await host.view('manifests', { sessionId: 's1' });

  // Every dynamic part of the view is a data binding, not a frozen literal.
  const json = JSON.stringify(view);
  assert.match(json, /"\$":"data\.statusText"/);
  assert.match(json, /"\$":"data\.factItems"/);
  assert.match(json, /"\$":"data\.riskItems"/);

  // The data function supplies real values for those bindings.
  const feed = host.subscribe('manifests', { sessionId: 's1' });
  await feed.settled;
  assert.equal(typeof feed.data.statusText, 'string');
  assert.ok(Array.isArray(feed.data.factItems));
  assert.ok(Array.isArray(feed.data.riskItems));
});

test('a patched report carries display fields the bindings can draw', async () => {
  const host = makeHost();
  serveBytes(host, { 'h-lock': encoder.encode(lockText) });
  const result = await host.invoke('manifests', {
    action: 'analyzed',
    scope: { sessionId: 's1' },
    value: pickValue([{ handle: 'h-lock', name: 'package-lock.json', bytes: lockText.length }]),
  });
  const patch = result.effects.find((e) => e.type === 'patch').data;
  assert.equal(patch.hasData, true);
  assert.match(patch.statusText, /1 个文件/);
  assert.ok(patch.factItems.length > 0, 'the key/value bindings need rows');
  assert.equal(patch.riskItems[0].title.length > 0, true);
  assert.equal(patch.report.counts.documents, 1);
});

test('nothing in the manifest or effects refers to installing or executing', () => {
  const host = makeHost();
  const row = JSON.stringify(host.contributions());
  for (const forbidden of ['install', 'approve', 'download', 'execute']) {
    assert.ok(!row.toLowerCase().includes(forbidden), 'contribution mentions ' + forbidden);
  }
});
