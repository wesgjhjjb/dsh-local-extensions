import {
  access,
  lstat,
  mkdir,
  readdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const runtimeFiles = [
  'index.js',
  'clinic.js',
  'host-sources.js',
  'privacy.js',
  'http.js',
  'operations.js',
  'presentation.js',
  'scanner/index.js',
];

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function assertDirectoryOrMissing(path) {
  try {
    const stat = await lstat(path);
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Error(`运行副本目录类型无效：${path}`);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function listJavaScriptFiles(directory) {
  if (!(await exists(directory))) return [];
  const files = [];

  async function visit(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        await visit(path);
      } else if ((entry.isFile() || entry.isSymbolicLink()) && entry.name.endsWith('.js')) {
        files.push(relative(directory, path).split(sep).join('/'));
      }
    }
  }

  await visit(directory);
  return files.sort();
}

async function pathState(path) {
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error(`运行副本目标不是普通文件：${path}`);
    }
    return { exists: true, contents: await readFile(path) };
  } catch (error) {
    if (error.code === 'ENOENT') return { exists: false, contents: null };
    throw error;
  }
}

async function planStaleBackups(outputRoot, unexpected) {
  const stale = [];
  for (const relativePath of unexpected) {
    const source = join(outputRoot, relativePath);
    const stat = await lstat(source);
    if (!stat.isFile() && !stat.isSymbolicLink()) continue;
    stale.push({ source, backup: `${source}.${randomUUID()}.bak` });
  }
  return stale;
}

async function cleanup(paths) {
  const failures = [];
  for (const path of paths) {
    try {
      await unlink(path);
    } catch (error) {
      if (error.code !== 'ENOENT') failures.push(error);
    }
  }
  if (failures.length) throw new AggregateError(failures, '清理构建临时文件失败');
}

export async function buildRuntime({
  root = dirname(fileURLToPath(import.meta.url)),
  checkOnly = false,
  clean = false,
  renameFile = rename,
} = {}) {
  if (checkOnly && clean) throw new Error('--check 和 --clean 不能同时使用');

  const sourceRoot = resolve(root);
  const runtimeRoot = join(sourceRoot, 'runtime');
  const outputRoot = join(runtimeRoot, 'visual');
  const sources = new Map();
  const missing = [];
  let mismatched = [];
  let unexpected = [];

  for (const path of runtimeFiles) {
    const sourcePath = join(sourceRoot, path);
    if (!(await exists(sourcePath))) {
      missing.push(path);
      continue;
    }
    sources.set(path, await readFile(sourcePath));
  }

  if (!checkOnly && missing.length > 0) {
    throw new Error(`源码文件缺失：${missing.join(', ')}`);
  }

  if (checkOnly) {
    const actualFiles = await listJavaScriptFiles(outputRoot);
    const expectedFiles = [...runtimeFiles].sort();
    unexpected = actualFiles.filter(path => !expectedFiles.includes(path));
    for (const [path, source] of sources) {
      const outputPath = join(outputRoot, path);
      const state = await pathState(outputPath);
      if (!state.exists || !source.equals(state.contents)) mismatched.push(path);
    }
    return {
      ok: missing.length === 0 && mismatched.length === 0 && unexpected.length === 0,
      files: runtimeFiles,
      missing,
      mismatched,
      unexpected,
    };
  }

  await assertDirectoryOrMissing(runtimeRoot);
  await assertDirectoryOrMissing(outputRoot);
  await mkdir(outputRoot, { recursive: true });

  const actualFiles = await listJavaScriptFiles(outputRoot);
  const expectedFiles = [...runtimeFiles].sort();
  unexpected = actualFiles.filter(path => !expectedFiles.includes(path));
  const stale = clean ? await planStaleBackups(outputRoot, unexpected) : [];
  const previous = new Map();
  const temporary = new Map();
  const backups = new Map();
  const installed = [];
  const staleMoved = [];
  const temporaryFiles = [];
  const backupFiles = [];

  try {
    for (const [path, contents] of sources) {
      const outputPath = join(outputRoot, path);
      await assertDirectoryOrMissing(dirname(outputPath));
      await mkdir(dirname(outputPath), { recursive: true });
      previous.set(path, await pathState(outputPath));

      const stagedPath = `${outputPath}.${randomUUID()}.tmp`;
      await writeFile(stagedPath, contents, { flag: 'wx' });
      temporary.set(path, stagedPath);
      temporaryFiles.push(stagedPath);

      if (previous.get(path).exists) {
        const backupPath = `${outputPath}.${randomUUID()}.bak`;
        backups.set(path, backupPath);
        backupFiles.push(backupPath);
      }
    }
    for (const entry of stale) backupFiles.push(entry.backup);

    for (const path of runtimeFiles) {
      const outputPath = join(outputRoot, path);
      const backupPath = backups.get(path);
      if (backupPath) await renameFile(outputPath, backupPath);
      installed.push(path);
      await renameFile(temporary.get(path), outputPath);
    }
    for (const entry of stale) {
      await renameFile(entry.source, entry.backup);
      staleMoved.push(entry);
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const entry of staleMoved.reverse()) {
      try {
        await renameFile(entry.backup, entry.source);
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    for (const path of installed.reverse()) {
      const outputPath = join(outputRoot, path);
      try {
        await unlink(outputPath).catch(unlinkError => {
          if (unlinkError.code !== 'ENOENT') throw unlinkError;
        });
        const backupPath = backups.get(path);
        if (backupPath && (await exists(backupPath))) await renameFile(backupPath, outputPath);
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    if (rollbackErrors.length) {
      throw new AggregateError([error, ...rollbackErrors], '运行副本构建失败且回滚不完整');
    }
    throw error;
  } finally {
    await cleanup(temporaryFiles);
  }

  await cleanup(backupFiles);
  const finalFiles = await listJavaScriptFiles(outputRoot);
  unexpected = finalFiles.filter(path => !expectedFiles.includes(path));
  mismatched = [];
  for (const [path, source] of sources) {
    const output = await readFile(join(outputRoot, path));
    if (!source.equals(output)) mismatched.push(path);
  }

  return {
    ok: missing.length === 0 && mismatched.length === 0 && (clean ? unexpected.length === 0 : true),
    files: runtimeFiles,
    missing,
    mismatched,
    unexpected,
  };
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath && pathToFileURL(invokedPath).href === import.meta.url) {
  const checkOnly = process.argv.includes('--check');
  const clean = process.argv.includes('--clean');
  const result = await buildRuntime({ checkOnly, clean });
  if (!result.ok) {
    console.error(JSON.stringify(result, null, 2));
    process.exitCode = 1;
  } else {
    console.log(
      `${checkOnly ? 'Runtime check' : 'Built runtime'} passed (${result.files.length} files).`,
    );
    if (result.unexpected.length) {
      console.warn(
        `未清理的额外 JavaScript 文件：${result.unexpected.join(', ')}；运行 npm run build:clean 明确清理。`,
      );
    }
  }
}
