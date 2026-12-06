import { build } from 'esbuild';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PACKAGE_ID = '@local/dsh-local-model-timeouts';
const sourceDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function buildClient({ root = sourceDirectory, write = true } = {}) {
  const directory = root instanceof URL ? fileURLToPath(root) : resolve(root);
  const result = await build({
    absWorkingDir: directory,
    entryPoints: ['client-source.js'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'cjs',
    target: 'es2022',
    external: ['react'],
    legalComments: 'none',
    sourcemap: false,
  });
  const bundled = result.outputFiles[0].text;
  const output = [
    'window.__ModuleLoader__.load({',
    '  id: ' + JSON.stringify(PACKAGE_ID) + ',',
    '  factory(require) {',
    '    const module = { exports: {} };',
    '    const exports = module.exports;',
    '    (function (require, module, exports) {',
    bundled,
    '    })(require, module, exports);',
    '    return module.exports.default ?? module.exports;',
    '  },',
    '});',
    '',
  ].join('\n');
  if (write) await atomicWrite(join(directory, 'client.js'), output);
  return output;
}

async function atomicWrite(path, contents) {
  const temporary = path + '.' + process.pid + '.tmp';
  try {
    await writeFile(temporary, contents, { flag: 'wx' });
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

export async function checkClient({ root = sourceDirectory } = {}) {
  const directory = root instanceof URL ? fileURLToPath(root) : resolve(root);
  const expected = await buildClient({ root: directory, write: false });
  try {
    const actual = await readFile(join(directory, 'client.js'), 'utf8');
    return { ok: actual === expected, reason: actual === expected ? undefined : 'client.js differs from its sources' };
  } catch (error) {
    if (error.code === 'ENOENT') return { ok: false, reason: 'client.js is missing' };
    throw error;
  }
}

async function main() {
  if (process.argv.includes('--check')) {
    const result = await checkClient();
    if (!result.ok) {
      console.error(result.reason);
      process.exitCode = 1;
      return;
    }
    console.log('Client bundle matches source.');
    return;
  }
  await buildClient();
  console.log('Built client.js.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
