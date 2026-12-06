import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildClient } from '../build.mjs';

const root = new URL('..', import.meta.url);

test('bundle metadata targets the DSH Web Plugins tab', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.dsh.client.platform, 'web');
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-api-remotes'));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-plugin-manager'));
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
});

test('generated Client module uses the DSH module loader and exact package id', async () => {
  const output = await buildClient({ root: new URL('..', import.meta.url), write: false });
  assert.match(output, /window\.__ModuleLoader__\.load/);
  assert.match(output, /@local\/dafeiyu-market-governance/);
  assert.match(output, /plugins\.tab/);
  assert.doesNotMatch(output, /\bfetch\s*\(/, 'all remote reads must go through the Host Remotes');
});

test('checked-in client output is reproducible', async () => {
  const expected = await buildClient({ root: new URL('..', import.meta.url), write: false });
  const actual = await readFile(new URL('../client.js', import.meta.url), 'utf8');
  assert.equal(actual, expected);
});
