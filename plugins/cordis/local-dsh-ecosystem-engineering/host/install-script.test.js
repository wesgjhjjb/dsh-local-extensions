import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdtemp, mkdir, writeFile, readFile, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const script = fileURLToPath(new URL('../install.mjs', import.meta.url));
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'ecosystem-installer-test-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const home = join(root, 'home');
  const bin = join(root, 'bin');
  const log = join(root, 'calls.jsonl');
  await mkdir(bin);
  for (const name of ['npm', 'dsh']) {
    await writeFile(join(bin, name), `#!${process.execPath}\nrequire('node:fs').appendFileSync(process.env.TEST_CALLS, JSON.stringify({name:${JSON.stringify(name)},args:process.argv.slice(2)})+'\\n');\n`, {mode: 0o755});
  }
  const run = args => spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8', env: {...process.env, DSH_HOME: home, PATH: bin, TEST_CALLS: log},
  });
  return {home, log, run};
}

test('installer help describes activation without calling package tools or creating a Profile', async t => {
  const {home, log, run} = await fixture(t);
  for (const flag of ['--help', '-h']) {
    const result = run([flag]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /prepare/i);
    assert.match(result.stdout, /plugin_manager/);
  }
  await assert.rejects(readdir(home), {code: 'ENOENT'});
  await assert.rejects(readFile(log), {code: 'ENOENT'});
});

test('installer rejects option-like profiles and extra arguments before writing', async t => {
  const {home, log, run} = await fixture(t);
  for (const args of [['--other'], ['-web'], ['../web'], ['web', 'other']]) {
    assert.notEqual(run(args).status, 0);
  }
  await assert.rejects(readdir(home), {code: 'ENOENT'});
  await assert.rejects(readFile(log), {code: 'ENOENT'});
});

test('explicit CLI package registration preserves baseline and forwards exact arguments', async t => {
  const {home, log, run} = await fixture(t);
  const profile = join(home, 'profiles', 'qa-profile');
  await mkdir(profile, {recursive: true});
  await writeFile(join(profile, 'package.json'), '{"private":true}\n');
  await writeFile(join(profile, 'cordis.patch.yml'), '# unrelated configuration\n');
  const result = run(['qa-profile']);
  assert.equal(result.status, 0, result.stderr);
  const calls = (await readFile(log, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].name, 'npm');
  assert.deepEqual(calls[0].args.slice(0, 3), ['pack', '--ignore-scripts', '--pack-destination']);
  const baseline = calls[0].args[3];
  assert.equal(await readFile(join(baseline, 'package.json'), 'utf8'), '{"private":true}\n');
  assert.equal(await readFile(join(baseline, 'cordis.patch.yml'), 'utf8'), '# unrelated configuration\n');
  assert.equal(calls[1].name, 'dsh');
  assert.deepEqual(calls[1].args, ['plugin', '--profile', 'qa-profile', 'add', join(baseline, 'local-dsh-ecosystem-engineering-0.1.0.tgz')]);
  assert.match(result.stdout, /does not select or activate/);
});
