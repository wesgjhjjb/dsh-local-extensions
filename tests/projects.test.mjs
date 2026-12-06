import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { installCommand, runProjects } from '../scripts/projects.mjs';

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));

test('installation honors the lockfile and disables unaudited lifecycle scripts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-install-policy-'));
  try {
    await writeFile(join(root, 'package-lock.json'), '{}');
    assert.deepEqual(await installCommand(root), ['npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund']]);
    await rm(join(root, 'package-lock.json'));
    await writeFile(join(root, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0');
    assert.deepEqual(await installCommand(root), ['pnpm', ['install', '--frozen-lockfile', '--ignore-scripts']]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('a selected native module with no unit tests fails verification', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-native-empty-unit-'));
  try {
    const nativeRoot = join(root, 'plugins', 'native');
    const scriptsRoot = join(nativeRoot, 'scripts');
    await mkdir(join(nativeRoot, 'local-empty'), { recursive: true });
    await mkdir(scriptsRoot, { recursive: true });
    await copyFile(
      join(repoRoot, 'plugins/native/scripts/test.mjs'),
      join(scriptsRoot, 'test.mjs'),
    );
    await copyFile(
      join(repoRoot, 'plugins/native/scripts/kit.cjs'),
      join(scriptsRoot, 'kit.cjs'),
    );

    const result = spawnSync(process.execPath, [
      'plugins/native/scripts/test.mjs',
      'unit',
      'local-empty',
    ], {
      cwd: root,
      encoding: 'utf8',
    });

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /NO UNIT TESTS: local-empty/);
    assert.match(result.stderr, /No unit tests executed/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a failed plugin prevents reporting a successful repository run', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-run-projects-'));
  try {
    await mkdir(join(root, 'failing'));
    await mkdir(join(root, 'passing'));
    const results = await runProjects(root, [
      { path: 'failing', command: [process.execPath, ['-e', 'process.exit(7)']] },
      { path: 'passing', command: [process.execPath, ['-e', 'process.exit(0)']] },
    ], { stdio: 'pipe' });
    assert.deepEqual(results.map(x => x.exitCode), [7, 0]);
    assert.equal(results.every(x => x.exitCode === 0), false);
  } finally { await rm(root, { recursive: true, force: true }); }
});
