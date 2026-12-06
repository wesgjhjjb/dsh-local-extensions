import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFile(resolve(root, path), 'utf8');
const manifest = JSON.parse(await read('package.json'));
const patch = await read('cordis.patch.yml');
const client = await read('client.js');
const source = await read('client-source.js');

assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
assert.equal(manifest.dsh.client.platform, 'web');
assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings-models'));
assert.ok(patch.includes('dsh-local-model-timeouts'));
assert.ok(patch.includes('@local/dsh-local-model-timeouts'));
assert.ok(client.includes('llm-pi-ai'));
assert.ok(client.includes('settings.models.provider-card'));
assert.ok(client.includes('configForms.get'));
assert.ok(client.includes('streamIdleTimeoutMs'));
assert.ok(client.includes('2147483647'));
assert.equal(manifest.icon, './icon.svg');
assert.ok(source.includes('stream-idle limit, not a total request deadline'));
assert.ok(source.includes('不是整个请求的总时限'));
assert.ok((await stat(resolve(root, 'icon.svg'))).size > 0);

const buildCheck = spawnSync(process.execPath, ['scripts/build-client.mjs', '--check'], { cwd: root, encoding: 'utf8' });
if (buildCheck.status !== 0) throw new Error(buildCheck.stderr || buildCheck.stdout || 'client build check failed');
const tests = spawnSync(process.execPath, ['--test'], { cwd: root, encoding: 'utf8' });
if (tests.status !== 0) throw new Error(tests.stderr || tests.stdout || 'timeout helper tests failed');
console.log('Timeout package manifest, slot binding, locale copy, icon, build output, and tests passed.');
console.log(tests.stdout.trim());
