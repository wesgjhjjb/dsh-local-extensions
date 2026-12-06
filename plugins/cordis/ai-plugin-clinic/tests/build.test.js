import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildRuntime, runtimeFiles } from '../build.mjs';
import { checkPackageFiles } from '../scripts/check-package.mjs';

const sourceFiles = [
  'index.js',
  'clinic.js',
  'host-sources.js',
  'privacy.js',
  'http.js',
  'operations.js',
  'presentation.js',
  'scanner/index.js',
];

test('build writes the canonical runtime files and check mode detects drift without writing', async t => {
  const root = await mkdtemp(join(tmpdir(), 'clinic-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  for (const [index, path] of sourceFiles.entries()) {
    const source = join(root, path);
    await mkdir(join(source, '..'), { recursive: true });
    await writeFile(source, `source-${index}`);
  }

  const built = await buildRuntime({ root });
  assert.deepEqual(built.files, runtimeFiles);
  assert.deepEqual(built.missing, []);
  assert.deepEqual(built.mismatched, []);
  assert.deepEqual(built.unexpected, []);

  const output = join(root, 'runtime/visual/clinic.js');
  await writeFile(output, 'stale-output');
  await writeFile(join(root, 'runtime/visual/old.js'), 'retired-output');

  const checked = await buildRuntime({ root, checkOnly: true });
  assert.deepEqual(checked.mismatched, ['clinic.js']);
  assert.deepEqual(checked.unexpected, ['old.js']);
  assert.equal(await readFile(output, 'utf8'), 'stale-output');

  const rebuilt = await buildRuntime({ root });
  assert.equal(rebuilt.ok, true);
  assert.deepEqual(rebuilt.unexpected, ['old.js']);
  assert.equal(await readFile(join(root, 'runtime/visual/old.js'), 'utf8'), 'retired-output');
});

test('a destination conflict cannot leave an earlier runtime file updated', async t => {
  const root = await mkdtemp(join(tmpdir(), 'clinic-build-conflict-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  await mkdir(join(root, 'runtime/visual/clinic.js'), { recursive: true });
  await writeFile(join(root, 'runtime/visual/index.js'), 'previous-runtime');
  for (const [index, path] of sourceFiles.entries()) {
    const source = join(root, path);
    await mkdir(join(source, '..'), { recursive: true });
    await writeFile(source, `source-${index}`);
  }

  await assert.rejects(() => buildRuntime({ root }));
  assert.equal(await readFile(join(root, 'runtime/visual/index.js'), 'utf8'), 'previous-runtime');
  assert.deepEqual(
    (await readdir(join(root, 'runtime/visual'))).filter(name => name.endsWith('.tmp')),
    [],
  );
});

test('a later rename failure restores the complete previous runtime', async t => {
  const root = await mkdtemp(join(tmpdir(), 'clinic-build-rollback-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  for (const [index, path] of sourceFiles.entries()) {
    const source = join(root, path);
    await mkdir(join(source, '..'), { recursive: true });
    await writeFile(source, `initial-${index}`);
  }
  await buildRuntime({ root });
  for (const [index, path] of sourceFiles.entries()) {
    await writeFile(join(root, path), `updated-${index}`);
  }

  await assert.rejects(
    () =>
      buildRuntime({
        root,
        renameFile: async (source, destination) => {
          if (destination === join(root, 'runtime/visual/clinic.js') && source.endsWith('.tmp')) {
            throw Error('injected rename failure');
          }
          await rename(source, destination);
        },
      }),
    /injected rename failure/,
  );
  for (const [index, path] of sourceFiles.entries()) {
    assert.equal(await readFile(join(root, 'runtime/visual', path), 'utf8'), `initial-${index}`);
  }
});

test('clean mode removes stale generated JavaScript and restores a passing build', async t => {
  const root = await mkdtemp(join(tmpdir(), 'clinic-build-clean-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  for (const [index, path] of sourceFiles.entries()) {
    const source = join(root, path);
    await mkdir(join(source, '..'), { recursive: true });
    await writeFile(source, `source-${index}`);
  }
  await buildRuntime({ root });
  await writeFile(join(root, 'runtime/visual/old.js'), 'retired-output');

  const result = await buildRuntime({ root, clean: true });
  assert.equal(result.ok, true);
  assert.deepEqual(result.unexpected, []);
});

test('clean failure restores stale files and the previous runtime', async t => {
  const root = await mkdtemp(join(tmpdir(), 'clinic-build-clean-rollback-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  for (const [index, path] of sourceFiles.entries()) {
    const source = join(root, path);
    await mkdir(join(source, '..'), { recursive: true });
    await writeFile(source, `initial-${index}`);
  }
  await buildRuntime({ root });
  const stalePath = join(root, 'runtime/visual/old.js');
  await writeFile(stalePath, 'retired-output');
  for (const [index, path] of sourceFiles.entries()) {
    await writeFile(join(root, path), `updated-${index}`);
  }

  await assert.rejects(
    () =>
      buildRuntime({
        root,
        clean: true,
        renameFile: async (source, destination) => {
          if (destination.startsWith(stalePath) && destination.endsWith('.bak')) {
            throw Error('injected stale rename failure');
          }
          await rename(source, destination);
        },
      }),
    /injected stale rename failure/,
  );
  assert.equal(await readFile(stalePath, 'utf8'), 'retired-output');
  for (const [index, path] of sourceFiles.entries()) {
    assert.equal(await readFile(join(root, 'runtime/visual', path), 'utf8'), `initial-${index}`);
  }
});

test('a missing source cannot leave a partially updated runtime', async t => {
  const root = await mkdtemp(join(tmpdir(), 'clinic-build-partial-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  await mkdir(join(root, 'runtime/visual'), { recursive: true });
  await writeFile(join(root, 'runtime/visual/index.js'), 'previous-runtime');
  for (const [index, path] of sourceFiles.entries()) {
    if (path === 'clinic.js') continue;
    const source = join(root, path);
    await mkdir(join(source, '..'), { recursive: true });
    await writeFile(source, `source-${index}`);
  }

  await assert.rejects(() => buildRuntime({ root }), /源码文件缺失/);
  assert.equal(await readFile(join(root, 'runtime/visual/index.js'), 'utf8'), 'previous-runtime');
});

test('check mode reports a missing source instead of silently publishing an incomplete runtime', async t => {
  const root = await mkdtemp(join(tmpdir(), 'clinic-build-missing-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  const result = await buildRuntime({ root, checkOnly: true });
  assert.equal(result.ok, false);
  assert.ok(result.missing.includes('index.js'));
  await assert.rejects(() => buildRuntime({ root }), /源码文件缺失/);
});
