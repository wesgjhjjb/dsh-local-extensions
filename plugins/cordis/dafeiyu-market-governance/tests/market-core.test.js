import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  RECOMMENDED_INDEXES,
  assessInstall,
  findConflicts,
  mergeIndexUrls,
  summarizeDuplicates,
} = require('../market-core.cjs');

const baseEntry = (overrides = {}) => ({
  name: '@acme/widget',
  title: 'Acme Widget',
  metadata: { labels: [] },
  ...overrides,
});

const baseVersion = (overrides = {}) => ({
  version: '1.2.3',
  source: { type: 'npm' },
  install: {
    spec: '@acme/widget@1.2.3',
    registry: 'https://registry.npmjs.org',
  },
  compatibility: { compatible: true },
  ...overrides,
});

const acceptedInspection = (overrides = {}) => ({
  status: 'accepted',
  name: '@acme/widget',
  version: '1.2.3',
  bundle: true,
  ...overrides,
});

test('publishes the three documented recommendation sources and source caveats', () => {
  assert.deepEqual(RECOMMENDED_INDEXES.map(({ id, url }) => ({ id, url })), [
    { id: 'dshopen', url: 'https://dshopen.org/index.json' },
    { id: 'dsh.so', url: 'https://cdn.dsh.so/market/top-rank.json' },
    { id: 'awesome', url: 'https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json' },
  ]);
  for (const index of RECOMMENDED_INDEXES) {
    assert.equal(typeof index.title, 'string');
    assert.equal(typeof index.trustNote, 'string');
    assert.ok(index.trustNote.length > 0);
  }
});

test('merges selected recommendation URLs without changing existing order or duplicates', () => {
  const existing = ['https://custom.example/index.json', RECOMMENDED_INDEXES[1].url];
  const selectedIds = ['dshopen', 'dsh.so', 'dshopen', 'unknown'];

  assert.deepEqual(mergeIndexUrls(existing, selectedIds), [
    'https://custom.example/index.json',
    RECOMMENDED_INDEXES[1].url,
    RECOMMENDED_INDEXES[0].url,
  ]);
  assert.deepEqual(existing, ['https://custom.example/index.json', RECOMMENDED_INDEXES[1].url]);
});

test('marks a matching exact npm bundle install ready and keeps source labels as warnings', () => {
  const result = assessInstall(
    baseEntry({ metadata: { labels: ['risk-pending', 'install-unverified', 'verified'] } }),
    baseVersion(),
    acceptedInspection(),
  );

  assert.equal(result.status, 'ready');
  assert.deepEqual(result.reasons, []);
  assert.deepEqual(result.warnings, [
    'warning: source label risk-pending is self-reported',
    'warning: source label install-unverified is self-reported',
  ]);
  assert.deepEqual(result.install, {
    spec: '@acme/widget@1.2.3',
    registry: 'https://registry.npmjs.org',
    title: 'Acme Widget',
    version: '1.2.3',
  });
});

test('resolves a localized title deterministically for the Plugins install dialog', () => {
  const result = assessInstall(
    baseEntry({ title: { en: 'Widget', 'zh-CN': '小组件' } }),
    baseVersion(),
    acceptedInspection(),
  );

  assert.equal(result.status, 'ready');
  assert.deepEqual(result.reasons, []);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.install.title, '小组件');
});

test('blocks explicit install and Host inspection disagreements', async (t) => {
  const cases = [
    {
      name: 'blocks a non-exact npm range',
      version: baseVersion({ install: { spec: '@acme/widget@^1.2.3' } }),
    },
    {
      name: 'blocks a Git install target',
      version: baseVersion({
        source: { type: 'git', url: 'https://example.test/repo', commit: 'a'.repeat(40) },
        install: { spec: 'git+https://example.test/repo#a'.concat('a'.repeat(39)) },
      }),
    },
    {
      name: 'blocks a refused inspection',
      inspection: acceptedInspection({ status: 'refused' }),
    },
    {
      name: 'blocks a package name mismatch',
      inspection: acceptedInspection({ name: '@other/widget' }),
    },
    {
      name: 'blocks a version mismatch',
      inspection: acceptedInspection({ version: '1.2.4' }),
    },
    {
      name: 'blocks a non-bundle package',
      inspection: acceptedInspection({ bundle: false }),
    },
    {
      name: 'blocks an incompatible version',
      version: baseVersion({ compatibility: { compatible: false } }),
    },
  ];

  for (const item of cases) {
    await t.test(item.name, () => {
      const result = assessInstall(
        item.entry ?? baseEntry(),
        item.version ?? baseVersion(),
        item.inspection ?? acceptedInspection(),
      );
      assert.equal(result.status, 'blocked');
      assert.ok(result.reasons.length > 0);
      assert.equal('install' in result, false);
      assert.equal('warnings' in result, false);
    });
  }
});

test('keeps incomplete or unverifiable install evidence unknown', async (t) => {
  const base = {
    entry: baseEntry(),
    version: baseVersion(),
    inspection: acceptedInspection(),
  };
  const missingCases = [
    ['entry name', { entry: { ...base.entry, name: undefined } }],
    ['version', { version: { ...base.version, version: undefined } }],
    ['source type', { version: { ...base.version, source: undefined } }],
    ['install target', { version: { ...base.version, install: undefined } }],
    ['install spec', { version: baseVersion({ install: {} }) }],
    ['inspection status', { inspection: acceptedInspection({ status: undefined }) }],
    ['inspection name', { inspection: acceptedInspection({ name: undefined }) }],
    ['inspection version', { inspection: acceptedInspection({ version: undefined }) }],
    ['bundle result', { inspection: acceptedInspection({ bundle: undefined }) }],
    ['compatibility result', { version: baseVersion({ compatibility: {} }) }],
  ];

  for (const [field, overrides] of missingCases) {
    await t.test('missing ' + field, () => {
      const result = assessInstall(
        overrides.entry ?? base.entry,
        overrides.version ?? base.version,
        overrides.inspection ?? base.inspection,
      );
      assert.equal(result.status, 'unknown');
      assert.ok(result.reasons.length > 0);
      assert.equal('install' in result, false);
      assert.equal('warnings' in result, false);
    });
  }

  assert.equal(assessInstall(undefined, base.version, base.inspection).status, 'unknown');
  assert.equal(assessInstall(base.entry, undefined, base.inspection).status, 'unknown');
  assert.equal(assessInstall(base.entry, base.version, undefined).status, 'unknown');
});

test('reports only duplicate npm names across sampled source URLs and labels coverage partial', () => {
  const result = summarizeDuplicates([
    {
      url: 'https://one.example/index.json',
      entries: [
        { name: '@acme/shared' },
        { name: '@acme/shared' },
        { name: '@acme/one-only' },
        { name: '@acme/one-only' },
        {},
      ],
    },
    {
      url: 'https://two.example/index.json',
      entries: [
        { name: '@acme/shared' },
        { name: '@acme/two-only' },
      ],
    },
    {
      url: 'https://three.example/index.json',
      entries: [{ name: '@acme/shared' }],
    },
  ]);

  assert.deepEqual(result, {
    duplicates: [{
      name: '@acme/shared',
      sources: [
        'https://one.example/index.json',
        'https://two.example/index.json',
        'https://three.example/index.json',
      ],
    }],
    coverage: { sourceCount: 3, entryCount: 8, partial: true },
  });
});

test('reports exact row and module conflicts across bundles, ignoring duplicates within one bundle', () => {
  const result = findConflicts([
    {
      name: '@acme/first',
      rows: [
        { rowId: 'shared-row', moduleName: 'first.module' },
        { rowId: 'shared-row', moduleName: 'first.module' },
        { rowId: 'local-row', moduleName: 'local.module' },
        { rowId: 'local-row', moduleName: 'local.module' },
      ],
    },
    {
      name: '@acme/second',
      rows: [
        { rowId: 'shared-row', moduleName: 'second.module' },
        { rowId: 'other-row', moduleName: 'first.module' },
      ],
    },
    { name: '@acme/empty', rows: [] },
  ]);

  assert.deepEqual(result, [
    { kind: 'duplicate-row-id', value: 'shared-row', bundles: ['@acme/first', '@acme/second'] },
    { kind: 'duplicate-module-name', value: 'first.module', bundles: ['@acme/first', '@acme/second'] },
  ]);
});
