import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClinic } from '../clinic.js';

const fixture = (fingerprint = 'first') => ({
  schemaVersion: 1,
  ruleVersion: '1.0.0',
  id: 'fixture',
  startedAt: '2026-11-26T10:00:00Z',
  finishedAt: '2026-11-26T10:00:01Z',
  status: 'completed',
  scope: 'test',
  coverage: { roots: [], gaps: [], skipped: [] },
  objects: [
    {
      id: 'obj',
      kind: 'skill',
      name: 'example',
      path: '/private/work/example/SKILL.md',
      scope: 'test',
      fingerprint,
      states: {},
    },
  ],
  issues: [
    {
      id: 'finding',
      ruleId: 'broken-link',
      title: '引用缺失',
      severity: 'maintenance',
      evidenceLevel: 'static',
      objectIds: ['obj'],
      scope: 'test',
      fingerprint,
      evidence: [
        {
          path: '/private/work/example/SKILL.md',
          line: 5,
          excerpt: 'API_KEY=example-placeholder',
        },
      ],
      impact: '引用不可读',
      gaps: [],
      suggestions: [{ title: '检查目标', action: '核对引用', verification: '重扫' }],
    },
  ],
  metrics: {},
});
async function setup(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'clinic-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const clinic = await createClinic({
    directory,
    collect: async () => ({ roots: [], runtime: {} }),
    scan: async () => fixture(),
    ...options,
  });
  t.after(() => clinic.close());
  return { clinic, directory };
}
async function settle(clinic) {
  for (let i = 0; i < 100; i++) {
    const s = await clinic.operate({ action: 'status' });
    if (!s.active) return s;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw Error('scan did not settle');
}

test('a saved scan is available after reopening and evidence is redacted before storage', async t => {
  const { clinic, directory } = await setup(t);
  assert.equal((await clinic.operate({ action: 'status' })).latest, null);
  const started = await clinic.operate({ action: 'start' });
  assert.ok(started.id);
  await settle(clinic);
  const history = await clinic.operate({ action: 'history' });
  assert.equal(history.items.length, 1);
  const issues = await clinic.operate({ action: 'issues' });
  assert.equal(issues.items[0].title, '引用缺失');
  assert.ok(!JSON.stringify(issues).includes('example-placeholder'));
  await clinic.close();
  const reopened = await createClinic({
    directory,
    collect: async () => ({}),
    scan: async () => fixture(),
  });
  t.after(() => reopened.close());
  assert.equal((await reopened.operate({ action: 'history' })).items.length, 1);
  const files = await readdir(join(directory, 'reports'));
  const saved = await readFile(join(directory, 'reports', files[0]), 'utf8');
  assert.ok(!saved.includes('example-placeholder'));
});

test('simultaneous starts share one job and cancellation is retained as a report', async t => {
  let release;
  const gate = new Promise(resolve => (release = resolve));
  const { clinic } = await setup(t, {
    collect: async ({ signal }) => {
      await gate;
      return { roots: [], runtime: {} };
    },
  });
  const [a, b] = await Promise.all([
    clinic.operate({ action: 'start' }),
    clinic.operate({ action: 'start' }),
  ]);
  assert.equal(a.id, b.id);
  assert.equal((await clinic.operate({ action: 'cancel' })).status, 'cancelling');
  release();
  await settle(clinic);
  assert.equal((await clinic.operate({ action: 'report' })).status, 'cancelled');
});

test('dispositions survive identical rescans but expire when the object fingerprint changes', async t => {
  let fingerprint = 'unchanged';
  const { clinic } = await setup(t, { scan: async () => fixture(fingerprint) });
  await clinic.operate({ action: 'start' });
  await settle(clinic);
  await clinic.operate({ action: 'disposition', issueId: 'finding', state: 'expected' });
  await clinic.operate({ action: 'start' });
  await settle(clinic);
  assert.equal((await clinic.operate({ action: 'issues' })).items[0].disposition, 'expected');
  fingerprint = 'changed';
  await clinic.operate({ action: 'start' });
  await settle(clinic);
  assert.equal((await clinic.operate({ action: 'issues' })).items[0].disposition, 'open');
});

test('export aliases private paths and rejects repair and arbitrary report paths', async t => {
  const { clinic } = await setup(t);
  await clinic.operate({ action: 'start' });
  await settle(clinic);
  const exported = await clinic.operate({ action: 'export', format: 'json' });
  assert.ok(!exported.text.includes('/private/work'));
  assert.ok(!exported.text.includes('sk-testSecret'));
  assert.equal(JSON.parse(exported.text).privacy.paths, 'aliased');
  await assert.rejects(() => clinic.operate({ action: 'repair' }), /操作类型无效/);
  await assert.rejects(() => clinic.operate({ action: 'report', scanId: '../../secrets' }), /无效/);
});

test('clinic uses validated Unicode code points consistently for queries and symptoms', async t => {
  const report = fixture();
  report.objects[0].name = '🧰'.repeat(150);
  const { clinic } = await setup(t, { scan: async () => report });
  await clinic.operate({ action: 'start' });
  await settle(clinic);

  const query = '🧰'.repeat(150) + 'missing';
  const result = await clinic.operate({ action: 'objects', query });
  assert.equal(result.total, 0);

  const symptom = '🧰'.repeat(1501);
  const diagnosis = await clinic.operate({ action: 'diagnose', symptom });
  assert.equal(diagnosis.symptom, symptom);
});

test('a corrupt disposition file is preserved instead of silently overwritten', async t => {
  const { clinic, directory } = await setup(t);
  await clinic.operate({ action: 'start' });
  await settle(clinic);
  await clinic.close();
  await writeFile(join(directory, 'dispositions.json'), 'broken-original');
  const reopened = await createClinic({
    directory,
    collect: async () => ({}),
    scan: async () => fixture(),
  });
  t.after(() => reopened.close());
  assert.ok((await reopened.operate({ action: 'status' })).warnings.length > 0);
  await assert.rejects(
    () => reopened.operate({ action: 'disposition', issueId: 'finding', state: 'ignored' }),
    /原件/,
  );
  assert.equal(await readFile(join(directory, 'dispositions.json'), 'utf8'), 'broken-original');
});
