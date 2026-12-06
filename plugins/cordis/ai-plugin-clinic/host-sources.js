import { readFile, readdir, lstat, realpath, access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { resolve, dirname, join, isAbsolute } from 'node:path';
import { parseDocument } from 'yaml';

const packageName = name =>
  typeof name === 'string'
    ? name.startsWith('@')
      ? name.split('/').slice(0, 2).join('/')
      : name.split('/')[0]
    : null;
async function json(path) {
  const s = await lstat(path);
  if (!s.isFile() || s.size > 1024 * 1024) throw Error('manifest 超过限制或不是普通文件');
  return JSON.parse(await readFile(path, 'utf8'));
}
async function existing(path) {
  try {
    await access(path);
    return true;
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
}
async function projectRoot(cwd) {
  let at = resolve(cwd);
  for (let n = 0; n < 64; n++) {
    if (await existing(join(at, '.git'))) return at;
    const parent = dirname(at);
    if (parent === at) break;
    at = parent;
  }
  return resolve(cwd);
}
async function runtimeAnchor(main) {
  if (!main) return null;
  let at = dirname(await realpath(main).catch(() => resolve(main)));
  for (let n = 0; n < 10; n++) {
    try {
      const file = join(at, 'package.json'),
        meta = await json(file);
      if (meta.name === '@deepseek-ai/dsh') return { file, meta };
    } catch {}
    const parent = dirname(at);
    if (parent === at) break;
    at = parent;
  }
  return null;
}
async function resolvePackage(name, anchors) {
  for (const anchor of anchors) {
    const req = createRequire(anchor);
    let bases;
    try {
      bases = req.resolve.paths(name) ?? [];
    } catch {
      continue;
    }
    for (const base of bases) {
      const path = join(base, name);
      try {
        const meta = await json(join(path, 'package.json'));
        if (meta.name === name) return { path, meta };
      } catch {}
    }
  }
  return null;
}

export async function collectSources({
  ctx,
  config = {},
  signal,
  environment = process.env,
  main = process.argv[1],
  cwd = process.cwd(),
}) {
  const dshHome = resolve(environment.DSH_HOME ?? join(homedir(), '.dsh'));
  const facts = ctx?.get?.('profileContext');
  const profile = facts?.name ?? environment.DSH_PROFILE ?? 'unknown';
  const profileDir = resolve(
    facts?.dir ?? environment.DSH_PROFILE_DIR ?? join(dshHome, 'profiles', profile),
  );
  const roots = [],
    gaps = [],
    seen = new Set();
  const check = () => {
    if (signal?.aborted) throw new DOMException('已停止', 'AbortError');
  };
  function add(path, kind, scope, priority, optional = true) {
    if (typeof path !== 'string' || !isAbsolute(path)) {
      gaps.push('存在未展开或非绝对扫描路径，已跳过。');
      return;
    }
    const key = JSON.stringify([resolve(path), kind, scope]);
    if (seen.has(key)) return;
    seen.add(key);
    roots.push({ path: resolve(path), kind, scope, priority, optional });
  }
  const runtime = { profile, plugins: [], bundles: [], gaps, hostVersion: 'unknown' };
  const manager = ctx?.get?.('pluginManager');
  if (manager) {
    const [plugins, bundles] = await Promise.allSettled([
      manager.listPlugins(),
      Promise.resolve().then(() => manager.listBundles()),
    ]);
    if (plugins.status === 'fulfilled')
      runtime.plugins = plugins.value.map(p => ({
        entryId: p.entryId,
        moduleName: p.moduleName,
        enabled: p.enabled,
        fiberPhase: p.fiberPhase,
        diagnostic: p.diagnostic,
        patchId: p.patchId,
      }));
    else gaps.push('插件运行清单读取失败：' + plugins.reason.message);
    if (bundles.status === 'fulfilled')
      runtime.bundles = bundles.value.map(b => ({
        name: b.name,
        version: b.version,
        enabled: b.enabled,
        installed: b.installed,
        availability: b.availability,
        error: b.error,
        rows: b.rows,
        source: b.source,
      }));
    else gaps.push('bundle 安装清单读取失败：' + bundles.reason.message);
  } else gaps.push('未连接宿主管理器；当前仅能进行磁盘静态清点，运行/启用状态未知。');
  check();
  const anchor = await runtimeAnchor(main);
  if (anchor) runtime.hostVersion = anchor.meta.version;
  const anchors = [
    anchor?.file,
    join(profileDir, 'package.json'),
    new URL('./package.json', import.meta.url),
  ].filter(Boolean);
  const packages = new Map();
  for (const name of new Set(
    [
      ...runtime.plugins.map(p => packageName(p.moduleName)),
      ...runtime.bundles.filter(b => b.availability !== 'missing').map(b => b.name),
    ].filter(Boolean),
  )) {
    check();
    const found = await resolvePackage(name, anchors);
    if (found) {
      add(found.path, 'package', `profile:${profile}`, 600, false);
      packages.set(name, found);
    } else gaps.push(`无法静态定位包 ${name}；仅保留宿主清单。`);
  }
  const workspaces = new Set([
    resolve(cwd),
    ...(Array.isArray(config.workspaceRoots) ? config.workspaceRoots : []),
  ]);
  try {
    for (const workspace of ctx?.get?.('workspaceRegistry')?.list?.() ?? [])
      if (typeof workspace.path === 'string') workspaces.add(workspace.path);
  } catch (e) {
    gaps.push('已登记工作区读取失败：' + e.message);
  }
  if (workspaces.size > 64) gaps.push('已登记工作区超过 64 个，仅检查前 64 个。');
  for (const workspace of [...workspaces].slice(0, 64)) {
    check();
    try {
      const root = await projectRoot(workspace);
      add(join(root, '.dsh', 'skills'), 'skills', `project:${root}`, 100);
      add(join(root, '.agents', 'skills'), 'skills', `project:${root}`, 200);
    } catch (e) {
      gaps.push('工作区根解析失败：' + e.message);
    }
  }
  add(join(dshHome, 'skills'), 'skills', 'user', 400);
  add(
    join(environment.DSH_AGENTS_HOME ?? join(homedir(), '.agents'), 'skills'),
    'skills',
    'user',
    500,
  );
  if (environment.DSH_BUNDLED_SKILL_DIR)
    add(resolve(environment.DSH_BUNDLED_SKILL_DIR), 'skills', 'bundled', 600);
  for (const root of config.extraSkillRoots ?? []) add(root, 'skills', 'custom', 300, false);
  try {
    const rows = ctx?.get?.('configEditor')?.configuration?.() ?? [];
    for (const row of rows) {
      if (row.entry?.options?.name !== '@deepseek-ai/dsh-skill-filesystem') continue;
      const value = { ...row.inherited, ...row.override };
      for (const path of value.customSkillDirs ?? []) add(path, 'skills', 'custom', 300, false);
      if (typeof value.bundledSkillDir === 'string')
        add(value.bundledSkillDir, 'skills', 'bundled', 600);
      if (typeof value.dshHome === 'string')
        add(join(value.dshHome, 'skills'), 'skills', 'user', 400);
      if (typeof value.agentsHome === 'string')
        add(join(value.agentsHome, 'skills'), 'skills', 'user', 500);
    }
  } catch (e) {
    gaps.push('自定义 Skill 根配置无法读取：' + e.message);
  }
  // Read profile data without loading its plugins or evaluating !!js.
  let profiles = [];
  try {
    profiles = (await readdir(join(dshHome, 'profiles'), { withFileTypes: true }))
      .filter(e => e.isDirectory())
      .map(e => e.name);
  } catch (e) {
    gaps.push('profile 目录不可读：' + e.message);
  }
  if (profiles.length > 32) gaps.push('profile 超过 32 个，仅清点前 32 个。');
  for (const item of profiles.slice(0, 32)) {
    check();
    const path = join(dshHome, 'profiles', item),
      scope = `profile:${item}`;
    const patch = join(path, 'cordis.patch.yml');
    if (await existing(patch)) {
      add(patch, 'config', scope, 0, false);
      try {
        const stat = await lstat(patch);
        if (!stat.isFile() || stat.size > 262144) throw Error('配置超过 256 KiB 或不是普通文件');
        const doc = parseDocument(await readFile(patch, 'utf8'), {
          customTags: [
            {
              tag: 'tag:yaml.org,2002:js',
              resolve: source => ({ unexpandedExpression: String(source) }),
            },
          ],
          uniqueKeys: true,
        });
        if (doc.errors.length) throw Error(doc.errors[0].message);
        const data = doc.toJS({ maxAliasCount: 20 });
        const visit = (node, depth = 0) => {
          if (depth > 32) throw Error('配置层级超过 32');
          if (!node || typeof node !== 'object') return;
          if (Array.isArray(node)) {
            for (const row of node) visit(row, depth + 1);
            return;
          }
          if (
            node.name === '@deepseek-ai/dsh-skill-filesystem' &&
            node.config &&
            typeof node.config === 'object'
          ) {
            const c = node.config;
            for (const value of Array.isArray(c.customSkillDirs) ? c.customSkillDirs : [])
              add(value, 'skills', scope + ':custom', 300, false);
            if (typeof c.bundledSkillDir === 'string')
              add(c.bundledSkillDir, 'skills', scope + ':bundled', 600, false);
          }
          if (Array.isArray(node.insert)) visit(node.insert, depth + 1);
        };
        visit(data);
      } catch (e) {
        gaps.push(`${scope} 的自定义 Skill 根提取不完整：${e.message}`);
      }
    }
    try {
      const meta = await json(join(path, 'package.json'));
      for (const name of Object.keys(meta.dependencies ?? {}).slice(0, 256)) {
        const found = await resolvePackage(
          name,
          [join(path, 'package.json'), anchor?.file].filter(Boolean),
        );
        if (found) add(found.path, 'package', scope, 600, false);
        else gaps.push(`${scope} 登记的包 ${name} 无可读 manifest。`);
      }
    } catch (e) {
      gaps.push(`${scope} 安装 manifest 读取失败：${e.message}`);
    }
  }
  for (const file of [join(dshHome, 'cordis.patch.yml'), ...(config.extraConfigFiles ?? [])])
    if (await existing(file)) add(file, 'config', 'home', 0, false);
  for (const { path, meta } of packages.values()) {
    if (typeof meta.dsh?.skills === 'string')
      add(resolve(path, meta.dsh.skills), 'skills', `package:${meta.name}`, 600, false);
    for (const sub of ['skills', 'agent-skills'])
      if (await existing(join(path, sub)))
        add(join(path, sub), 'skills', `package:${meta.name}`, 600, false);
  }
  gaps.push(
    '未调用 skills.list/snapshot 或未知 provider，避免发现动作执行 provider 逻辑；运行时 Skill 获胜条目、实际读入与调用状态未知。',
  );
  gaps.push('仅当前 profile 有可信运行清单；其他 profile/预设为静态来源，不推断当前会话生效状态。');
  gaps.push('未检查全部工具/事件注册、实际模型请求、端口/锁竞争、执行重复、动态行为或远端主机。');
  return { roots, runtime };
}
