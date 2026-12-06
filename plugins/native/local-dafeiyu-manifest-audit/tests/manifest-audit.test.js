import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeDocuments,
  compareVersionStrings,
  packageNameFromLockPath,
  reportToMarkdown,
} from '../lib/manifest-audit.js';

const AT = '2026-12-03T02:00:00+08:00';
const at = () => AT;

const doc = (name, value) => ({ name, text: typeof value === 'string' ? value : JSON.stringify(value) });

const lockfile = (packages) => ({
  name: 'demo',
  lockfileVersion: 3,
  packages: { '': { name: 'demo', version: '1.0.0' }, ...packages },
});

const pluginManifest = (overrides = {}) => ({
  name: '@acme/widget',
  version: '1.2.3',
  dsh: { bundle: { patch: './cordis.patch.yml' } },
  engines: { dsh: '>=0.2.1-rc.2 <0.3.0-0' },
  ...overrides,
});

test('packageNameFromLockPath reads scoped and nested dependency paths', () => {
  assert.equal(packageNameFromLockPath('node_modules/left-pad'), 'left-pad');
  assert.equal(packageNameFromLockPath('node_modules/@scope/pkg'), '@scope/pkg');
  assert.equal(packageNameFromLockPath('node_modules/a/node_modules/b'), 'b');
  assert.equal(packageNameFromLockPath('node_modules/a/node_modules/@s/c'), '@s/c');
  assert.equal(packageNameFromLockPath(''), null);
  assert.equal(packageNameFromLockPath('src/index.js'), null);
});

test('compareVersionStrings orders by numeric segments', () => {
  assert.equal(compareVersionStrings('1.2.3', '1.2.4'), -1);
  assert.equal(compareVersionStrings('1.10.0', '1.9.9'), 1);
  assert.equal(compareVersionStrings('^1.2.3', '1.2.3'), 0);
  assert.equal(compareVersionStrings('2.0.0', '2.0.0'), 0);
});

test('detects one package resolved to two versions', () => {
  const { report } = analyzeDocuments([
    doc('package-lock.json', lockfile({
      'node_modules/left-pad': { version: '1.0.0' },
      'node_modules/a/node_modules/left-pad': { version: '2.0.0' },
    })),
  ], { now: at });

  assert.equal(report.observedAt, AT);
  assert.equal(report.counts.risks, 1);
  const risk = report.risks[0];
  assert.equal(risk.id, 'duplicate-package');
  assert.equal(risk.subject, 'left-pad');
  assert.match(risk.message, /1.0.0/);
  assert.match(risk.message, /2.0.0/);
  assert.equal(report.details.duplicates[0].copies.length, 2);
  assert.equal(report.facts.find((f) => f.id === 'duplicate-count').value, 1);
});

test('a single resolved copy is not a duplicate', () => {
  const { report } = analyzeDocuments([
    doc('package-lock.json', lockfile({ 'node_modules/left-pad': { version: '1.0.0' } })),
  ], { now: at });
  assert.equal(report.details.duplicates.length, 0);
  assert.equal(report.counts.risks, 0);
});

test('flags a DSH plugin package missing bundle patch and engines.dsh', () => {
  const { report } = analyzeDocuments([
    // declares dsh (so DSH treats it as a plugin) but carries neither dsh.bundle.patch nor engines.dsh
    doc('package.json', { name: '@acme/bare', version: '0.1.0', dsh: {}, dependencies: { 'left-pad': '^1.0.0' } }),
  ], { now: at });

  const risk = report.risks.find((r) => r.id === 'missing-compatibility-field');
  assert.ok(risk, 'expected a missing-compatibility-field risk');
  assert.equal(risk.subject, '@acme/bare');
  assert.match(risk.message, /dsh\.bundle\.patch/);
  assert.match(risk.message, /engines\.dsh/);
  assert.equal(report.details.missingFields[0].missing.length, 2);
});

test('a complete DSH plugin manifest produces no missing-field risk', () => {
  const { report } = analyzeDocuments([doc('package.json', pluginManifest())], { now: at });
  assert.equal(report.risks.filter((r) => r.id === 'missing-compatibility-field').length, 0);
  assert.equal(report.facts.find((f) => f.id === 'missing-field-count').value, 0);
});

test('flags a contribution id repeated across dshGo slots', () => {
  const { report } = analyzeDocuments([
    doc('package.json', pluginManifest({
      dshGo: {
        v: 1,
        contributes: {
          'composer.actions': [{ id: 'run', label: 'Run' }],
          'message.actions': [{ id: 'run', label: 'Run again' }],
        },
      },
    })),
  ], { now: at });

  const risk = report.risks.find((r) => r.id === 'duplicate-contribution-id');
  assert.ok(risk, 'expected a duplicate-contribution-id risk');
  assert.match(risk.message, /run/);
  assert.equal(report.details.duplicateContributionRows[0].slots.length, 2);
});

test('flags a resolved version below the declared floor', () => {
  const { report } = analyzeDocuments([
    doc('package.json', { name: 'demo', version: '1.0.0', dependencies: { 'left-pad': '^2.0.0' } }),
    doc('package-lock.json', lockfile({ 'node_modules/left-pad': { version: '1.0.0' } })),
  ], { now: at });

  const risk = report.risks.find((r) => r.id === 'version-mismatch');
  assert.ok(risk, 'expected a version-mismatch risk');
  assert.match(risk.message, /\^2\.0\.0/);
  assert.match(risk.message, /1\.0\.0/);
});

test('malformed, empty and non-object JSON are reported as unknown, not guessed', () => {
  const { report } = analyzeDocuments([
    doc('broken.json', '{ not json'),
    doc('empty.json', ''),
    doc('array.json', '[1,2,3]'),
  ], { now: at });

  assert.equal(report.counts.documents, 0);
  assert.equal(report.counts.risks, 0);
  const kinds = report.unknowns.map((u) => u.kind);
  assert.ok(kinds.includes('malformed'));
  assert.ok(kinds.includes('empty'));
  assert.ok(kinds.includes('no-readable-data'));
  for (const unknown of report.unknowns) {
    assert.ok(unknown.message.length > 0, 'every unknown states a reason');
  }
});

test('no supplied file at all reports no-readable-data without inventing facts', () => {
  const { report } = analyzeDocuments([], { now: at });
  assert.equal(report.counts.documents, 0);
  assert.equal(report.risks.length, 0);
  assert.equal(report.unknowns[0].kind, 'no-readable-data');
  assert.equal(report.facts.find((f) => f.id === 'documents-read').value, 0);
  assert.equal(report.facts.find((f) => f.id === 'packages-seen').value, 0);
});

test('an unrecognised shape is reported as unclassified instead of a clean pass', () => {
  const { report } = analyzeDocuments([doc('thing.json', { hello: 'world' })], { now: at });
  assert.equal(report.counts.documents, 1);
  assert.ok(report.unknowns.some((u) => u.kind === 'unclassified'));
});

test('a document without text is unknown, not treated as empty', () => {
  const { report } = analyzeDocuments([{ name: 'nope.json' }], { now: at });
  assert.equal(report.unknowns[0].kind, 'unreadable');
  assert.match(report.unknowns[0].message, /no text/);
});

test('report keeps facts and risks in separate lists', () => {
  const { report } = analyzeDocuments([
    doc('package-lock.json', lockfile({
      'node_modules/dup': { version: '1.0.0' },
      'node_modules/a/node_modules/dup': { version: '2.0.0' },
    })),
  ], { now: at });

  assert.ok(report.facts.every((f) => !('severity' in f)));
  assert.ok(report.risks.every((r) => r.severity && r.id && r.message));
  assert.ok(!report.facts.some((f) => f.id.startsWith('duplicate-package')));
});

test('markdown export separates facts and risks and disclaims measurement', () => {
  const { report } = analyzeDocuments([
    doc('package.json', { name: '@acme/bare', version: '0.1.0' }),
  ], { now: at });
  const markdown = reportToMarkdown(report);

  assert.match(markdown, /# Manifest audit/);
  assert.match(markdown, /## Facts/);
  assert.match(markdown, /## Risks/);
  assert.match(markdown, /does not install, execute or sandbox/i);
  assert.match(markdown, /does not measure run time or token usage/i);
  assert.ok(!/token usage: \d+/i.test(markdown));
  assert.ok(markdown.indexOf('## Facts') < markdown.indexOf('## Risks'));
});

test('markdown export is honest about a clean read', () => {
  const { report } = analyzeDocuments([
    doc('package-lock.json', lockfile({ 'node_modules/left-pad': { version: '1.0.0' } })),
  ], { now: at });
  const markdown = reportToMarkdown(report);
  assert.match(markdown, /No risk was found/);
  assert.doesNotMatch(markdown, /duplicate-package/);
});

test('analysis is a pure function of the input', () => {
  const input = [doc('package-lock.json', lockfile({ 'node_modules/a': { version: '1.0.0' } }))];
  const first = analyzeDocuments(input, { now: at });
  const second = analyzeDocuments(input, { now: at });
  assert.deepEqual(first, second);
  assert.equal(input[0].text, JSON.stringify(lockfile({ 'node_modules/a': { version: '1.0.0' } })));
});
