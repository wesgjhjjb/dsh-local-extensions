import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { collectSources } from '../host-sources.js';

test('collects registered plugin and Skill sources without invoking providers or executing YAML', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'clinic-source-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dsh = join(dir, 'home'),
    profile = join(dsh, 'profiles', 'example'),
    workspace = join(dir, 'project'),
    install = join(dir, 'installation'),
    pkg = join(install, 'node_modules', '@fixture', 'plugin');
  for (const path of [
    profile,
    join(workspace, '.git'),
    join(workspace, 'child'),
    join(install, 'lib'),
    pkg,
  ])
    await mkdir(path, { recursive: true });
  await writeFile(
    join(install, 'package.json'),
    JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.9.0' }),
  );
  await writeFile(join(install, 'lib', 'bin.js'), 'throw new Error("MUST NOT RUN")');
  await writeFile(
    join(pkg, 'package.json'),
    JSON.stringify({ name: '@fixture/plugin', version: '1.0.0', main: 'index.js' }),
  );
  await writeFile(join(profile, 'package.json'), '{"dependencies":{}}');
  await writeFile(
    join(profile, 'cordis.patch.yml'),
    '- insert:\n    - name: "@deepseek-ai/dsh-skill-filesystem"\n      config:\n        customSkillDirs: ["' +
      join(dir, 'custom') +
      '"]\n        evil: !!js "process.exit(81)"\n',
  );
  let providerCalls = 0;
  const ctx = {
    get(name) {
      return {
        profileContext: { name: 'example', dir: profile },
        pluginManager: {
          listPlugins: async () => [
            { entryId: 'row', moduleName: '@fixture/plugin', enabled: true, fiberPhase: 'active' },
          ],
          listBundles: () => [],
        },
        workspaceRegistry: { list: () => [{ path: workspace }] },
        skills: {
          list() {
            providerCalls++;
            throw Error('provider invoked');
          },
        },
      }[name];
    },
  };
  const result = await collectSources({
    ctx,
    environment: { DSH_HOME: dsh, DSH_PROFILE: 'example', DSH_PROFILE_DIR: profile },
    main: join(install, 'lib', 'bin.js'),
    cwd: join(workspace, 'child'),
  });
  assert.equal(result.runtime.hostVersion, '0.9.0');
  assert.equal(result.runtime.profile, 'example');
  assert.equal(providerCalls, 0);
  assert.ok(result.roots.some(r => r.path === pkg && r.kind === 'package'));
  assert.ok(result.roots.some(r => r.path === join(workspace, '.dsh', 'skills')));
  assert.ok(result.roots.some(r => r.path === join(dir, 'custom')));
  assert.ok(result.runtime.gaps.some(g => g.includes('未知 provider')));
  assert.ok(!result.roots.some(r => r.path === '/sdcard'));
});
