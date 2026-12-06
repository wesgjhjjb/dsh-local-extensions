import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAuditReport, renderAuditMarkdown} from './audit-report.js';

test('aggregate report projects approved fields and omits nested paths, messages, credentials, and Skill bodies', () => {
  const report = buildAuditReport({
    packageInspection: {
      status: 'passed', source: 'local', name: 'fixture', version: '1.2.3', contentSha256: 'a'.repeat(64),
      manifestSha256: 'b'.repeat(64), fileCount: 3, byteCount: 42, spec: '/home/alice/private/plugin',
      lifecycleScripts: ['postinstall'],
    },
    skillRuntime: {
      view: 'calling-agent', diskComplete: true, runtimeComplete: true, total: 1,
      entries: [{name: 'sample-skill', status: 'user-only', path: '/home/alice/.dsh/skills/sample/SKILL.md', invocation: {modelInvocable: false, userInvocable: true}, body: 'BODY_SENTINEL'}],
      runtimeEntries: [{name: 'sample-skill', path: 'C:\\Users\\alice\\secret.md'}],
      probe: {status: 'loadable', name: 'sample-skill', path: '/home/alice/private/SKILL.md', text: 'PROBE_BODY_SENTINEL'},
      warnings: [],
      error: 'API_KEY=VERY_SECRET /home/alice',
    },
  });
  const json = JSON.stringify(report);
  const markdown = renderAuditMarkdown(report);
  for (const secret of ['SUPER_SECRET', 'VERY_SECRET', 'BODY_SENTINEL', 'PROBE_BODY_SENTINEL', 'SECRET_WARNING', '/home/alice', 'C:\\Users\\alice']) {
    assert.equal(json.includes(secret), false, `JSON leaked ${secret}`);
    assert.equal(markdown.includes(secret), false, `Markdown leaked ${secret}`);
  }
  assert.equal(report.status, 'partial');
  assert.equal(report.packageInspection.name, 'fixture');
  assert.equal(report.skillRuntime.entries[0].status, 'user-only');
  assert.equal(report.skillRuntime.probe.status, 'loadable');
  assert.match(markdown, /loadable/);
});

test('runtime warnings and unresolved entries prevent a complete evidence status', () => {
  const base = {view: 'calling-agent', diskComplete: true, runtimeComplete: true, total: 0, entries: [], probe: {status: 'loadable', name: 'sample-skill'}};
  const warning = buildAuditReport({packageInspection: {status: 'denied'}, skillRuntime: {...base, warnings: ['ignored invalid YAML at private path']}});
  assert.equal(warning.skillRuntime.status, 'partial');
  const unknown = buildAuditReport({packageInspection: {status: 'denied'}, skillRuntime: {...base, total: 1, entries: [{name: 'sample-skill', status: 'runtime-unknown'}]}});
  assert.equal(unknown.skillRuntime.status, 'partial');
});

test('host view and incomplete snapshots never become current Agent complete evidence', () => {
  const host = buildAuditReport({packageInspection: null, skillRuntime: {view: 'host', diskComplete: true, runtimeComplete: true, entries: [], probe: {status: 'loadable'}}});
  assert.equal(host.skillRuntime.status, 'unknown');
  assert.equal(host.status, 'partial');
  const incomplete = buildAuditReport({packageInspection: {name: 'fixture'}, skillRuntime: {view: 'calling-agent', diskComplete: true, runtimeComplete: false, entries: [], probe: {status: 'unknown'}}});
  assert.equal(incomplete.skillRuntime.status, 'partial');
  assert.equal(incomplete.status, 'partial');
});

test('static inspection failures remain visible and are not represented as a pass', () => {
  const report = buildAuditReport({packageInspection: {status: 'denied', error: 'secret path'}, skillRuntime: null});
  assert.equal(report.packageInspection.status, 'unavailable');
  assert.equal(report.status, 'unavailable');
  assert.equal(JSON.stringify(report).includes('secret path'), false);
});

test('failed probes, unknown totals, provider failures and pagination never report complete', () => {
  const base = {view: 'calling-agent', diskComplete: true, runtimeComplete: true, total: 0, entries: [], warnings: []};
  for (const override of [
    {probe: {status: 'load-failed'}},
    {probe: {status: 'unknown'}},
    {probe: {status: 'runtime-unknown'}},
    {total: undefined},
    {total: 1},
    {offset: 1},
    {runtimeError: {code: 'registry-unavailable'}},
    {error: 'SECRET_PROVIDER_REASON'},
    {diskComplete: false},
  ]) {
    const report = buildAuditReport({skillRuntime: {...base, ...override}});
    assert.equal(report.skillRuntime.status, 'partial', JSON.stringify(override));
    assert.equal(JSON.stringify(report).includes('SECRET_PROVIDER_REASON'), false);
  }
  const rows = Array.from({length: 101}, (_, index) => ({name: `skill-${index}`, status: 'model-visible'}));
  const report = buildAuditReport({skillRuntime: {...base, entries: rows, total: rows.length}});
  assert.equal(report.skillRuntime.entries.length, 100);
  assert.equal(report.skillRuntime.status, 'partial');
});
