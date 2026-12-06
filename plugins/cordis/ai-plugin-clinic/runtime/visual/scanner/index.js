import { open, readdir, lstat, realpath, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, resolve, dirname, relative, isAbsolute, basename } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { parseDocument } from 'yaml';
import semver from 'semver';
import { redactText } from '../privacy.js';
const hash = v => createHash('sha256').update(v).digest('hex');
const inside = (root, path) => {
  const rel = relative(root, path);
  return (
    !isAbsolute(rel) &&
    rel !== '..' &&
    !rel.startsWith('..' + (process.platform === 'win32' ? '\\' : '/'))
  );
};
const secret = path =>
  /(?:^|[\\/])(?:\.env(?:\.[^\\/]*)?|\.credentials[^\\/]*|credentials(?:\.[^\\/]*)?|\.npmrc|\.netrc|\.pypirc|id_rsa|id_ed25519|id_ecdsa|id_dsa|\.docker[\\/]config\.json|\.aws[\\/]credentials)(?:$|[\\/])/i.test(
    path,
  );
const forbidden = new Set([
  'node_modules',
  '.git',
  '.system',
  'assets',
  'scripts',
  'dist',
  'build',
  '.cache',
]);
function proseOnly(source) {
  let fence = null;
  const masked = source
    .split('\n')
    .map(line => {
      const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (marker) {
        if (!fence) fence = marker[1];
        else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
        return ' '.repeat(line.length);
      }
      return fence ? ' '.repeat(line.length) : line;
    })
    .join('\n');
  return masked.replace(/(`+)([^`]|(?!\1)`)*?\1/g, part => part.replace(/[^\n]/g, ' '));
}
export async function scanInventory({
  roots = [],
  runtime = {},
  signal,
  onProgress = () => {},
  limits = {},
} = {}) {
  const startedAt = new Date().toISOString(),
    objects = [],
    issues = [],
    coverage = { roots: [], gaps: [...(runtime.gaps ?? [])], skipped: [] };
  const maxFile = Math.min(limits.maxFileBytes ?? 262144, 1048576),
    maxObjects = Math.min(limits.maxObjects ?? 4000, 10000),
    maxBytes = Math.min(limits.maxBytes ?? 16777216, 33554432),
    maxDepth = Math.min(limits.maxDepth ?? 5, 10);
  const physical = new Map(),
    bodies = new Map();
  let totalBytes = 0,
    processed = 0,
    cancelled = false,
    entries = 0;
  const check = () => {
    if (signal?.aborted) throw new DOMException('扫描已停止', 'AbortError');
  };
  const skip = (path, reason) => {
    if (coverage.skipped.length < 1000) coverage.skipped.push({ path, reason });
    else if (!coverage.gaps.includes('跳过记录超过 1000 条，余项省略。'))
      coverage.gaps.push('跳过记录超过 1000 条，余项省略。');
  };
  const progress = phase =>
    onProgress({ phase, discovered: objects.length, processed, skipped: coverage.skipped.length });
  async function text(path, boundary) {
    check();
    if (secret(path)) throw Error('凭据文件不读取');
    const real = await realpath(path);
    if (!inside(boundary, real)) throw Error('符号链接目标超出扫描根');
    const before = await lstat(real);
    if (!before.isFile()) throw Error('不是普通文件');
    if (before.size > maxFile || totalBytes + before.size > maxBytes)
      throw Error('超过文件或总文本大小限制');
    const handle = await open(real, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > maxFile) throw Error('文件读取前发生变化');
      const buffer = Buffer.alloc(Math.min(stat.size + 1, maxFile + 1));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      totalBytes += bytesRead;
      if (bytesRead > maxFile) throw Error('文件超过限制');
      const after = await handle.stat();
      if (stat.size !== after.size || stat.mtimeMs !== after.mtimeMs || stat.ino !== after.ino)
        throw Error('扫描期间文件不稳定');
      return {
        real,
        text: new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytesRead)),
        stat,
      };
    } finally {
      await handle.close();
    }
  }
  function issue(
    ruleId,
    title,
    obj,
    {
      severity = 'maintenance',
      level = 'static',
      excerpt = '',
      line = 1,
      impact = '此对象的静态声明需要检查。',
      action = '核对来源与原文后修正。',
      verification = '修正后重新扫描，并在目标作用域验收实际功能。',
      gaps = [],
    } = {},
  ) {
    if (issues.length >= 6000) {
      if (!coverage.gaps.includes('问题单达到 6000 条上限。'))
        coverage.gaps.push('问题单达到 6000 条上限。');
      return;
    }
    const fingerprint = hash([ruleId, obj.fingerprint, obj.scope, excerpt].join('|'));
    issues.push({
      id: hash(ruleId + '|' + obj.id + '|' + line + '|' + excerpt).slice(0, 24),
      ruleId,
      title,
      severity,
      evidenceLevel: level,
      objectIds: [obj.id],
      scope: obj.scope,
      fingerprint,
      evidence: [
        {
          path: obj.path,
          line,
          excerpt: redactText(String(excerpt)).slice(0, 1200),
          fingerprint: obj.fingerprint,
        },
      ],
      impact,
      gaps,
      suggestions: [{ title: '建议处理', action, verification }],
    });
  }
  function register(data, root) {
    const key = data.physicalId,
      source = {
        path: data.path,
        root: root.path,
        scope: root.scope,
        priority: root.priority ?? null,
      };
    if (physical.has(key)) {
      const obj = physical.get(key);
      if (!obj.sources.some(s => s.path === source.path && s.scope === source.scope))
        obj.sources.push(source);
      return { obj, fresh: false };
    }
    if (objects.length >= maxObjects) throw Error('对象数量达到扫描上限');
    const obj = {
      ...data,
      id: hash(key).slice(0, 24),
      sources: [source],
      scope: root.scope ?? 'unknown',
      states: {
        disk: 'present',
        registered: 'unknown',
        enabled: 'unknown',
        running: 'unknown',
        visible: 'unknown',
        loaded: 'unknown',
        called: 'unknown',
        ...data.states,
      },
    };
    physical.set(key, obj);
    objects.push(obj);
    return { obj, fresh: true };
  }
  function yaml(source) {
    const doc = parseDocument(source, {
      uniqueKeys: true,
      customTags: [
        { tag: 'tag:yaml.org,2002:js', resolve: s => ({ __unexpandedExpression: String(s) }) },
      ],
    });
    if (doc.errors.length) throw Error(doc.errors[0].message.split('\n')[0]);
    return { data: doc.toJS({ maxAliasCount: 20 }), dynamic: source.includes('!!js') };
  }
  async function skill(path, root, boundary) {
    const input = await text(path, boundary),
      normalized = input.text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const { obj, fresh } = register(
      {
        kind: 'skill',
        name: basename(dirname(path)),
        path,
        physicalId: input.real,
        fingerprint: hash(normalized),
        description: '',
      },
      root,
    );
    if (!fresh) return;
    let meta;
    const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
    try {
      if (!match) throw Error('缺少 YAML frontmatter');
      meta = yaml(match[1]).data;
      if (!meta || typeof meta !== 'object') throw Error('frontmatter 必须为映射');
      if (
        typeof meta.name !== 'string' ||
        !meta.name.trim() ||
        typeof meta.description !== 'string' ||
        !meta.description.trim()
      )
        throw Error('name / description 必须为非空文本');
      obj.name = meta.name;
      obj.description = redactText(meta.description).slice(0, 1600);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(meta.name) || meta.name.length > 64)
        issue('skill-standard-name', 'Skill 名称不符合标准格式', obj, {
          severity: 'info',
          excerpt: 'name: ' + meta.name,
          impact: '标准格式检查；宿主可能支持扩展名称，不据此断言加载失败。',
          action: '若要跨宿主分发，使用最多 64 位小写字母、数字与单连字符。',
        });
    } catch (e) {
      issue('skill-frontmatter', 'Skill 元数据无法读取', obj, {
        excerpt: e.message,
        impact: '此文件可能无法进入 Skill 目录。',
        action: '补全有效 YAML 的 name 与 description；不执行正文中的操作指令。',
      });
    }
    bodies.set(obj.id, {
      normalized,
      body: match ? normalized.slice(match[0].length) : normalized,
    });
    for (const ref of proseOnly(normalized).matchAll(/\[[^\]]*\]\(([^\s)]+)(?:\s+[^)]*)?\)/g)) {
      const raw = ref[1].replace(/^<|>$/g, '');
      if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(raw)) continue;
      let target;
      try {
        target = decodeURIComponent(raw.split('#')[0]);
      } catch {
        continue;
      }
      if (!target) continue;
      const location = resolve(dirname(path), target),
        line = normalized.slice(0, ref.index).split('\n').length;
      if (!inside(boundary, location)) {
        skip(location, '引用超出根边界，未检查');
        continue;
      }
      try {
        const actual = await realpath(location);
        if (!inside(boundary, actual)) skip(location, '引用符号链接超出根边界，未检查');
      } catch (e) {
        if (e.code === 'ENOENT')
          issue('broken-reference', 'Skill 本地引用不存在', obj, {
            line,
            excerpt: ref[0],
            impact: '按此来源读取的本地资料不可用。',
            action: '核对目标相对路径；恢复目标或更新引用。',
          });
        else skip(location, '引用检查失败：' + e.code);
      }
    }
  }
  async function walk(path, root, boundary, depth = 0, visited = new Set()) {
    check();
    if (depth > maxDepth) {
      skip(path, '超过目录深度限制');
      return;
    }
    const real = await realpath(path);
    if (!inside(boundary, real)) {
      skip(path, '符号链接目标越界');
      return;
    }
    if (visited.has(real)) {
      skip(path, '重复或循环目录');
      return;
    }
    visited.add(real);
    const list = await readdir(path, { withFileTypes: true });
    for (const entry of list) {
      check();
      if (++entries > 20000) throw Error('目录条目达到 20000 上限');
      if (secret(entry.name) || forbidden.has(entry.name)) continue;
      const candidate = join(path, entry.name);
      try {
        let stat = entry.isSymbolicLink() ? await lstat(await realpath(candidate)) : entry;
        if (stat.isDirectory()) await walk(candidate, root, boundary, depth + 1, visited);
        else if (
          stat.isFile() &&
          (entry.name === 'SKILL.md' || (depth === 0 && entry.name.endsWith('.md')))
        )
          await skill(candidate, root, boundary);
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        skip(candidate, e.message);
      }
      processed++;
      if (processed % 20 === 0) {
        progress('reading');
        await new Promise(r => setImmediate(r));
      }
    }
  }
  async function pkg(path, root, boundary) {
    const input = await text(join(path, 'package.json'), boundary),
      meta = JSON.parse(input.text);
    const { obj, fresh } = register(
      {
        kind: 'plugin',
        name: meta.name ?? basename(path),
        version: meta.version,
        path: join(path, 'package.json'),
        physicalId: input.real,
        fingerprint: hash(input.text),
        description: redactText(meta.description ?? ''),
      },
      root,
    );
    if (!fresh) return;
    const rows = (runtime.plugins ?? []).filter(
      p => p.moduleName === meta.name || p.moduleName?.startsWith(meta.name + '/'),
    );
    if (rows.length) {
      obj.runtimeEntries = rows;
      obj.states.registered = true;
      obj.states.enabled = rows.some(p => p.enabled);
      obj.states.running = rows.some(p => p.fiberPhase === 'active');
    }
    for (const row of rows)
      if (row.enabled && ['failed', 'error'].includes(row.fiberPhase))
        issue('runtime-failed', '宿主报告插件加载失败', obj, {
          severity: 'degraded',
          excerpt: JSON.stringify({
            entry: row.entryId,
            phase: row.fiberPhase,
            diagnostic: row.diagnostic,
          }),
          impact: '已启用条目未成功运行。',
          action: '先读取对应宿主诊断，按错误定位依赖或配置；不要由条目错误推断唯一根因。',
        });
    const entryPaths = new Set();
    if (typeof meta.main === 'string') entryPaths.add(meta.main);
    const collect = (value, depth = 0) => {
      if (depth > 10) return;
      if (typeof value === 'string' && value.startsWith('./') && !value.includes('*'))
        entryPaths.add(value);
      else if (value && typeof value === 'object')
        for (const [key, v] of Object.entries(value))
          if (key !== 'types' && key !== 'typings') collect(v, depth + 1);
    };
    collect(meta.exports);
    if (typeof meta.dsh?.bundle?.patch === 'string') entryPaths.add(meta.dsh.bundle.patch);
    for (const entry of entryPaths) {
      const target = resolve(boundary, entry);
      if (!inside(boundary, target)) {
        skip(target, '包入口越界');
        continue;
      }
      try {
        await access(target);
      } catch (e) {
        if (e.code === 'ENOENT')
          issue('package-entry', '插件包声明的入口不存在', obj, {
            excerpt: entry,
            impact: '声明此入口的消费方可能无法加载。',
            action: '恢复包内入口或修正 manifest；需要重装时通过正式插件管理器。',
          });
        else skip(target, e.message);
      }
    }
    const requirement = meta.engines?.dsh ?? meta.peerDependencies?.['@deepseek-ai/dsh'];
    if (
      requirement &&
      semver.valid(runtime.hostVersion) &&
      semver.validRange(requirement) &&
      !semver.satisfies(runtime.hostVersion, requirement, { includePrerelease: true })
    )
      issue('host-version', '插件声明的宿主版本不匹配', obj, {
        severity: 'degraded',
        excerpt: `requires ${requirement}; host ${runtime.hostVersion}`,
        impact: '宿主管理器可能阻止激活。',
        action: '使用维护者明确支持当前宿主的包；不猜测可用版本。',
      });
    for (const sub of ['skills', 'agent-skills']) {
      try {
        const target = join(path, sub);
        if ((await lstat(target)).isDirectory())
          await walk(target, { ...root, scope: 'package:' + obj.name }, boundary);
      } catch (e) {
        if (e.code !== 'ENOENT') skip(join(path, sub), e.message);
      }
    }
  }
  async function configFile(path, root, boundary) {
    const input = await text(path, boundary);
    const { obj, fresh } = register(
      {
        kind: 'config',
        name: basename(path),
        path,
        physicalId: input.real,
        fingerprint: hash(input.text),
      },
      root,
    );
    if (!fresh) return;
    try {
      const parsed = yaml(input.text);
      if (parsed.dynamic)
        coverage.gaps.push(`配置 ${path} 含动态表达式，已保留未展开，不对有效值作判断。`);
    } catch (e) {
      issue('config-parse', '配置文本无法按数据解析', obj, {
        severity: 'degraded',
        excerpt: e.message,
        impact: '配置语法可能阻止加载；未执行其中表达式。',
        action: '用宿主受管编辑流程修正格式，再确认生效。',
      });
    }
  }
  for (const root of roots) {
    check();
    const item = { ...root, status: 'pending', objectCount: 0 };
    coverage.roots.push(item);
    const before = objects.length;
    try {
      const real = await realpath(root.path),
        boundary = root.kind === 'config' ? dirname(real) : real;
      const stat = await lstat(real);
      if (root.kind === 'skills' && stat.isDirectory()) await walk(root.path, root, boundary);
      else if (root.kind === 'package' && stat.isDirectory()) await pkg(root.path, root, boundary);
      else if (root.kind === 'config' && stat.isFile()) await configFile(root.path, root, boundary);
      else throw Error('根类型与文件类型不匹配');
      item.status = 'read';
    } catch (e) {
      if (e.name === 'AbortError') {
        item.status = 'cancelled';
        cancelled = true;
        break;
      }
      item.status = e.code === 'ENOENT' && root.optional ? 'absent' : 'failed';
      item.reason = e.message;
      if (item.status === 'failed') coverage.gaps.push(`${root.path}：${e.message}`);
    }
    item.objectCount = objects.length - before;
    processed++;
    progress('reading');
  }
  if (!cancelled) {
    try {
      check();
      progress('analyzing');
      const names = new Map(),
        contents = new Map();
      for (const obj of objects.filter(o => o.kind === 'skill')) {
        const same = contents.get(obj.fingerprint);
        if (same) {
          issue('content-duplicate', 'Skill 内容完全重复', obj, {
            severity: 'info',
            excerpt: `与 ${same.path} 完整内容哈希相同（只统一 BOM/换行）。`,
            impact: '仅证明磁盘文本重复，不代表重复读入或重复执行。',
            action: '核对来源维护关系、作用域和引用后决定是否保留；不要自动删除。',
          });
        } else contents.set(obj.fingerprint, obj);
        const prior = names.get(obj.name) ?? [];
        for (const other of prior) {
          const scopes = new Set([...obj.sources, ...other.sources].map(s => s.scope));
          const known = [...scopes].every(s => s && s !== 'unknown');
          issue(
            'same-name',
            known ? '发现同名 Skill，需按作用域解释' : '同名 Skill 的生效范围待核实',
            obj,
            {
              severity: 'info',
              level: 'risk',
              excerpt: `另一个来源 ${other.path}；来源作用域 ${[...scopes].join(' / ')}`,
              impact: '可能属于预期覆盖；未取得实际获胜条目，不能判定冲突。',
              action: '在目标 profile/工作区核对最终目录；正常覆盖标为预期行为。',
              gaps: ['未调用未知 provider，也未观测实际注入/调用。'],
            },
          );
        }
        prior.push(obj);
        names.set(obj.name, prior);
      }
      const skills = objects.filter(o => o.kind === 'skill' && o.description),
        tokens = s =>
          new Set(
            (s.toLowerCase().match(/[a-z]{3,}|[\u4e00-\u9fff]{2,}/g) ?? []).filter(
              w =>
                ![
                  'this',
                  'when',
                  'with',
                  'from',
                  'that',
                  'your',
                  'skill',
                  'skills',
                  'use',
                  'and',
                  'the',
                  'for',
                ].includes(w),
            ),
          );
      let pairs = 0;
      for (let i = 0; i < skills.length && pairs < 100000; i++) {
        check();
        for (let j = i + 1; j < skills.length && pairs++ < 100000; j++) {
          const a = skills[i],
            b = skills[j];
          if (a.name === b.name || a.fingerprint === b.fingerprint) continue;
          const route = /(?:route|routing|router|dispatch|路由|分派)/i;
          if (route.test(a.description) !== route.test(b.description)) continue;
          const ta = tokens(a.description),
            tb = tokens(b.description);
          if (ta.size < 3 || tb.size < 3) continue;
          const common = [...ta].filter(x => tb.has(x)).length,
            score = common / (ta.size + tb.size - common);
          if (score >= 0.8)
            issue('functional-overlap', 'Skill 描述存在功能重叠候选', b, {
              severity: 'info',
              level: 'risk',
              excerpt: `另一个来源 ${a.path}；描述词项 Jaccard=${score.toFixed(2)}。`,
              impact: '仅表示静态描述相似，不证明冲突、重复执行或应该删除。',
              action: '比较两者的触发条件、输入输出与专长；可互补时保留并明确范围。',
              gaps: ['未调用模型作语义判断；未观测实际调用。'],
            });
        }
      }
      if (pairs >= 100000) coverage.gaps.push('功能重叠候选比较达到 100000 对上限，未比较余项。');
    } catch (e) {
      if (e.name === 'AbortError') cancelled = true;
      else throw e;
    }
  }
  const finishedAt = new Date().toISOString();
  progress(cancelled ? 'cancelled' : 'done');
  return {
    schemaVersion: 1,
    ruleVersion: '1.0.0',
    id: randomUUID(),
    startedAt,
    finishedAt,
    status: cancelled
      ? 'cancelled'
      : coverage.gaps.length || coverage.skipped.length
        ? 'partial'
        : 'completed',
    scope: runtime.profile ? `profile:${runtime.profile} 与已登记本地来源` : '配置的本地来源',
    coverage,
    objects,
    issues,
    metrics: {
      durationMs: Date.parse(finishedAt) - Date.parse(startedAt),
      textBytes: totalBytes,
      objects: objects.length,
      issues: issues.length,
      processed,
    },
  };
}
