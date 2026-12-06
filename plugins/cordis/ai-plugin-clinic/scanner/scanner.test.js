import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanInventory } from './index.js';
test('finds broken local references without executing skill instructions and preserves logical aliases', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'clinic-scan-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'skills', 'alpha'), { recursive: true });
  await writeFile(
    join(dir, 'skills', 'alpha', 'SKILL.md'),
    '---\nname: alpha\ndescription: Test local references\n---\n[missing](references/no.md)\nRun process.exit(88)',
  );
  await symlink(join(dir, 'skills'), join(dir, 'alias'));
  const r = await scanInventory({
    roots: [
      { path: join(dir, 'skills'), kind: 'skills', scope: 'user' },
      { path: join(dir, 'alias'), kind: 'skills', scope: 'user' },
    ],
  });
  assert.equal(r.objects.filter(o => o.kind === 'skill').length, 1);
  assert.equal(r.objects[0].sources.length, 2);
  assert.ok(r.issues.some(i => i.ruleId === 'broken-reference'));
  assert.equal(r.status, 'completed');
});
test('treats duplicate content and names across scopes as informational and reports functional overlap only as a lead', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'clinic-rules-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [folder, name] of [
    ['a', 'shared'],
    ['b', 'shared'],
    ['c', 'other'],
  ]) {
    await mkdir(join(dir, folder));
    await writeFile(
      join(dir, folder, 'SKILL.md'),
      `---\nname: ${name}\ndescription: Review database schema migrations and indexes\n---\nCheck documented database changes.`,
    );
  }
  const report = await scanInventory({
    roots: [
      { path: join(dir, 'a'), kind: 'skills', scope: 'user' },
      { path: join(dir, 'b'), kind: 'skills', scope: 'project:test' },
      { path: join(dir, 'c'), kind: 'skills', scope: 'user' },
    ],
  });
  assert.ok(report.issues.some(i => i.ruleId === 'content-duplicate' && i.severity === 'info'));
  assert.ok(
    report.issues
      .filter(i => i.ruleId === 'same-name')
      .every(i => i.severity === 'info' && i.evidenceLevel === 'risk'),
  );
  assert.ok(
    report.issues.some(i => i.ruleId === 'functional-overlap' && i.evidenceLevel === 'risk'),
  );
});
test('package symlink resolves runtime entry without treating omitted type declarations as a runtime fault', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'clinic-package-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'actual'));
  await writeFile(
    join(dir, 'actual', 'package.json'),
    JSON.stringify({
      name: 'fixture-plugin',
      exports: { '.': { types: './missing.d.ts', default: './index.js' } },
    }),
  );
  await writeFile(join(dir, 'actual', 'index.js'), 'throw Error("not run")');
  await symlink(join(dir, 'actual'), join(dir, 'linked'));
  const report = await scanInventory({
    roots: [{ path: join(dir, 'linked'), kind: 'package', scope: 'test' }],
  });
  assert.equal(report.issues.length, 0);
  assert.equal(report.coverage.skipped.length, 0);
});
test('does not report example links inside fenced or inline code as missing resources', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'clinic-examples-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(
    join(dir, 'SKILL.md'),
    '---\nname: examples\ndescription: Test examples\n---\n```markdown\n[example](missing.md)\n```\nUse `[other](also-missing.md)` as a template.',
  );
  const report = await scanInventory({ roots: [{ path: dir, kind: 'skills', scope: 'user' }] });
  assert.equal(report.issues.length, 0);
});
test('does not read npm credential files even when configured as a scan root', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'clinic-credentials-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const credentialPaths = [
    '.npmrc',
    '.netrc',
    '.pypirc',
    '.docker/config.json',
    '.aws/credentials',
    'id_rsa',
    'id_ed25519',
    'id_ecdsa',
    'id_dsa',
  ];

  for (const [index, path] of credentialPaths.entries()) {
    const credentialFile = join(dir, path);
    await mkdir(join(credentialFile, '..'), { recursive: true });
    const sentinel = `private-token-sentinel-${index}`;
    await writeFile(credentialFile, `authToken: ${sentinel}`);
    const report = await scanInventory({
      roots: [{ path: credentialFile, kind: 'config', scope: 'custom', optional: false }],
    });

    assert.equal(report.coverage.roots[0].status, 'failed', path);
    assert.match(report.coverage.roots[0].reason, /凭据文件不读取/, path);
    assert.equal(report.objects.length, 0, path);
    assert.ok(!JSON.stringify(report).includes(sentinel), path);
  }
});

test('reports size limits and out-of-root symlinks without reading them', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'clinic-boundary-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'root'));
  await mkdir(join(dir, 'outside'));
  await writeFile(join(dir, 'outside', 'SKILL.md'), '---\nname: secret\ndescription: Outside\n---');
  await symlink(join(dir, 'outside'), join(dir, 'root', 'escape'));
  await mkdir(join(dir, 'root', 'huge'));
  await writeFile(join(dir, 'root', 'huge', 'SKILL.md'), 'x'.repeat(2048));
  const report = await scanInventory({
    roots: [{ path: join(dir, 'root'), kind: 'skills', scope: 'test' }],
    limits: { maxFileBytes: 100 },
  });
  assert.equal(report.objects.length, 0);
  assert.equal(report.status, 'partial');
  assert.ok(report.coverage.skipped.length >= 2);
});
