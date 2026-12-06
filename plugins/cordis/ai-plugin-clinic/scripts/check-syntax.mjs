import { readdir } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const ignoredDirectories = new Set(['.git', 'node_modules', 'runtime', 'dist', 'coverage']);
const files = [];

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) await collect(path);
    } else if (entry.isFile() && /\.(?:c|m)?js$/.test(entry.name)) {
      files.push(path);
    }
  }
}

await collect(root);
files.sort();
const failed = [];

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) failed.push(relative(root, file));
}

if (failed.length) {
  console.error(`Syntax check failed for ${failed.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log(`Syntax check passed (${files.length} files).`);
}
