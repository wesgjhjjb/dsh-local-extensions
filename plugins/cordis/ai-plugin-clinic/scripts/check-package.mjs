import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runtimeFiles } from '../build.mjs';

export const requiredPackageFiles = [
  'package.json',
  ...runtimeFiles,
  'client.js',
  'cordis.patch.yml',
  'locale/en.json',
  'locale/zh.json',
  'icon.svg',
  'README.md',
  'GLOSSARY.md',
  'docs/architecture.md',
  'LICENSE',
  ...runtimeFiles.map(path => `runtime/visual/${path}`),
];

export function checkPackageFiles(inputFiles) {
  const files = inputFiles instanceof Set ? inputFiles : new Set(inputFiles);
  const missing = requiredPackageFiles.filter(path => !files.has(path));
  const forbidden = [...files].filter(
    path =>
      /(^|\/)(?:node_modules|tests|scanner\/.*\.test\.js)(?:\/|$)/.test(path) ||
      path.startsWith('runtime/release/'),
  );
  return { missing, forbidden };
}

function runPackageCheck() {
  const command = process.env.npm_execpath ? process.execPath : 'npm';
  const args = process.env.npm_execpath
    ? [process.env.npm_execpath, 'pack', '--dry-run', '--ignore-scripts', '--json']
    : ['pack', '--dry-run', '--ignore-scripts', '--json'];
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    shell: !process.env.npm_execpath && process.platform === 'win32',
  });

  if (result.status !== 0) {
    process.stderr.write(result.stderr || 'npm pack --dry-run failed\n');
    process.exit(result.status ?? 1);
  }

  let packageResult;
  try {
    packageResult = JSON.parse(result.stdout)[0];
  } catch {
    console.error('无法读取 npm pack --dry-run 的 JSON 输出。');
    process.exit(1);
  }

  const files = new Set(packageResult.files.map(file => file.path.replace(/^\.\//, '')));
  const checked = checkPackageFiles(files);
  if (checked.missing.length || checked.forbidden.length) {
    console.error(JSON.stringify(checked, null, 2));
    process.exitCode = 1;
  } else {
    console.log(`Package contents passed (${files.size} files).`);
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath && pathToFileURL(invokedPath).href === import.meta.url) runPackageCheck();
