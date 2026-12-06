import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFile(resolve(root, path), 'utf8');
const manifest = JSON.parse(await read('package.json'));
const patch = await read('cordis.patch.yml');
const client = await read('client.js');
const riskTest = await read('test/risk.test.js');
const handoffTest = await read('test/handoff.test.js');
const clientTest = await read('test/client.test.js');
const en = JSON.parse(await read('locale/en.json'));
const zh = JSON.parse(await read('locale/zh.json'));
const icon = await stat(resolve(root, 'icon.svg'));

assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
assert.equal(manifest.dsh.client.platform, 'web');
assert.equal(manifest.exports['./client'], './client.js');
assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'));
assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session'));
assert.match(patch, /id: session-guard[\s\S]*name: '@local\/session-guard'/);
assert.ok(!patch.includes('dsh-experimental-client-ui-stats'));
assert.ok(!patch.includes('inspector-profile'));
assert.equal(typeof en.meta?.title, 'string');
assert.equal(typeof en.meta?.description, 'string');
assert.equal(typeof zh.meta?.title, 'string');
assert.equal(typeof zh.meta?.description, 'string');
assert.ok(icon.size > 0 && icon.size <= 256 * 1024);
assert.match(await read('icon.svg'), /^<svg\b/);
assert.ok(client.includes("useProjection('sessionStats')"));
assert.ok(client.includes("useProjection('contextPressure')"));
assert.ok(client.includes('captureInsertion'));
assert.ok(!client.includes('inputActions.submit'));
assert.ok(riskTest.includes('whole-log completed steps'));
assert.ok(handoffTest.includes('without submitting'));
assert.ok(clientTest.includes('public full-log projection'));

const buildCheck = spawnSync(process.execPath, ['scripts/build-client.mjs', '--check'], { cwd: root, encoding: 'utf8' });
if (buildCheck.status !== 0) throw new Error(buildCheck.stderr || buildCheck.stdout || 'client build check failed');
const testRun = spawnSync(process.execPath, ['--test'], { cwd: root, encoding: 'utf8' });
if (testRun.status !== 0) throw new Error(testRun.stderr || testRun.stdout || 'tests failed');

console.log('Bundle manifest, locales, icon, public projection usage, handoff seam, build artifact, and tests passed.');
console.log(testRun.stdout.trim());
