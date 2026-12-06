// Clean npm/package lifecycle QA. This never installs into a DSH Profile.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {cp, mkdtemp, mkdir, readFile, realpath, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const source = dirname(fileURLToPath(import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), 'ecosystem-clean-install-'));
const project = join(temporary, 'source');
const consumer = join(temporary, 'consumer');
// Avoid using the active Profile or user DSH home in subprocesses.
const env = {...process.env, DSH_HOME: join(temporary, 'dsh-home')};
delete env.NODE_PATH;
delete env.NODE_OPTIONS;
delete env.ECOSYSTEM_VERIFY_OUTPUT;
async function run(command, args, cwd, capture = false) {
  const result = await new Promise((resolve, reject) => {
    const child = spawn(command, args, {cwd, env, shell: false, stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit'});
    let output = '';
    child.stdout?.on('data', data => { output += data; });
    child.on('error', reject);
    child.on('close', (code, signal) => resolve({code, signal, output}));
  });
  assert.equal(result.code, 0, `${command} ${args.join(' ')} failed (${result.code}, ${result.signal})`);
  return result.output;
}
try {
  await cp(source, project, {recursive: true, filter: path => !['node_modules', '.git', 'evidence', '.artifacts'].includes(basename(path))});
  await run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], project);
  // Peer modules must resolve inside this fresh QA tree, never the original checkout.
  const dependency = await realpath(join(project, 'node_modules', '@deepseek-ai', 'dsh-skill-filesystem'));
  assert.ok(dependency.startsWith(project + '/'), 'dependency resolves outside the clean QA copy');
  await run('npm', ['test'], project);
  const packed = JSON.parse(await run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', temporary], project, true))[0];
  for (const path of ['host/index.js', 'host/extension-audit.js', 'host/audit-report.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'verify.mjs']) {
    assert.ok(packed.files.some(file => file.path === path), `archive missing ${path}`);
  }
  assert.ok(!packed.files.some(file => /(^|\/)(node_modules|evidence|\.env|\.git)(\/|$)/.test(file.path)), 'archive includes private or generated material');
  await mkdir(consumer);
  await writeFile(join(consumer, 'package.json'), JSON.stringify({private: true, type: 'module'}));
  await run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', join(temporary, packed.filename)], consumer);
  await run(process.execPath, ['--input-type=module', '-e', "for (const suffix of ['', '/compatibility', '/characters', '/gitlab']) await import('local-dsh-ecosystem-engineering' + suffix); console.log('Packed exports imported successfully');"], consumer);
  await run('npm', ['uninstall', '--ignore-scripts', '--no-audit', '--no-fund', 'local-dsh-ecosystem-engineering'], consumer);
  const manifest = JSON.parse(await readFile(join(consumer, 'package.json'), 'utf8'));
  assert.ok(!manifest.dependencies?.['local-dsh-ecosystem-engineering']);
  await assert.rejects(realpath(join(consumer, 'node_modules', 'local-dsh-ecosystem-engineering')), {code: 'ENOENT'});
  console.log('PASS: clean npm ci, full tests, packed install/import/uninstall. DSH Profile activation, phone UI and production GitLab remain unverified.');
} finally {
  // Only delete the verified directory this process created.
  const resolved = await realpath(temporary);
  assert.equal(resolved, join(await realpath(tmpdir()), basename(temporary)));
  assert.ok(basename(resolved).startsWith('ecosystem-clean-install-'));
  await rm(resolved, {recursive: true, force: true});
}
