import { mkdir, readdir, readFile, writeFile, rename, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { sanitize, exportSafe, markdownReport } from './privacy.js';
import { validateOperation } from './operations.js';

const validId = /^[a-zA-Z0-9_-]{1,90}$/;
const dispositions = new Set(['open', 'accepted', 'ignored', 'expected']);
const now = () => new Date().toISOString();
function keyOf(issue, version) {
  return createHash('sha256')
    .update(JSON.stringify([issue.ruleId, version, issue.scope, issue.fingerprint]))
    .digest('hex');
}
function summary(report) {
  const counts = { blocking: 0, degraded: 0, maintenance: 0, info: 0 };
  for (const issue of report.issues ?? [])
    counts[issue.severity] = (counts[issue.severity] ?? 0) + 1;
  return {
    id: report.id,
    startedAt: report.startedAt,
    finishedAt: report.finishedAt,
    status: report.status,
    scope: report.scope,
    objectCount: report.objects?.length ?? 0,
    issueCount: report.issues?.length ?? 0,
    counts,
  };
}
async function atomicJson(file, value) {
  const temp = file + '.' + randomUUID() + '.tmp';
  await writeFile(temp, JSON.stringify(value, null, 2), { mode: 0o600, flag: 'wx' });
  await rename(temp, file);
}
async function boundedJson(file, maximum = 24 * 1024 * 1024) {
  const stat = await lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maximum)
    throw Error('非普通文件或超过读取限制');
  return JSON.parse(await readFile(file, 'utf8'));
}

export async function createClinic({ directory, collect, scan }) {
  if (!directory || typeof collect !== 'function' || typeof scan !== 'function')
    throw Error('缺少扫描依赖');
  const reportsDir = join(directory, 'reports');
  await mkdir(reportsDir, { recursive: true, mode: 0o700 });
  const reports = new Map(),
    warnings = [];
  let handled = {},
    handledWritable = true,
    active = null,
    task = null,
    closed = false,
    writeQueue = Promise.resolve();
  const warn = message => {
    if (warnings.length < 100) warnings.push(String(message));
  };
  try {
    const state = await boundedJson(join(directory, 'dispositions.json'), 2 * 1024 * 1024);
    if (
      state.schemaVersion === 1 &&
      state.items &&
      typeof state.items === 'object' &&
      !Array.isArray(state.items)
    )
      handled = state.items;
    else {
      handledWritable = false;
      warn('处理记录格式不支持，未覆盖原件。');
    }
  } catch (e) {
    if (e.code !== 'ENOENT') {
      handledWritable = false;
      warn('处理记录无法读取，原件保留：' + e.message);
    }
  }
  const names = (await readdir(reportsDir))
    .filter(n => /^[a-zA-Z0-9_-]+\.json$/.test(n))
    .sort()
    .reverse();
  if (names.length > 200) warn('历史超过 200 份，本次只索引文件名最新的 200 份；旧文件保留。');
  let loadedBytes = 0;
  for (const name of names.slice(0, 200)) {
    try {
      const file = join(reportsDir, name),
        stat = await lstat(file);
      if (loadedBytes + stat.size > 64 * 1024 * 1024) throw Error('历史索引超过 64 MiB 总读取限制');
      const report = await boundedJson(file);
      if (
        report.schemaVersion !== 1 ||
        !Array.isArray(report.objects) ||
        !Array.isArray(report.issues) ||
        !validId.test(report.id)
      )
        throw Error('报告结构或版本不支持');
      loadedBytes += stat.size;
      reports.set(report.id, report);
    } catch (e) {
      warn('一份历史报告无法读取，原件保留：' + name + ' — ' + e.message);
    }
  }
  try {
    const previous = await boundedJson(join(directory, 'active.json'), 1024 * 1024);
    if (['running', 'cancelling'].includes(previous.status))
      warn('上次扫描在完成前中断；只读扫描不会重放写入，重新扫描可重建快照。');
  } catch (e) {
    if (e.code !== 'ENOENT') warn('上次运行状态不可读。');
  }
  const latest = () =>
    [...reports.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const getReport = id => {
    if (id !== undefined && !validId.test(id)) throw Error('无效扫描 ID');
    const result = id ? reports.get(id) : latest();
    if (!result) throw Error('尚无可用扫描，请先运行一键全面扫描');
    return result;
  };
  const withDisposition = (issue, report) => ({
    ...issue,
    disposition: handled[keyOf(issue, report.ruleVersion)]?.state ?? 'open',
  });
  function safeActive() {
    if (!active) return null;
    return {
      id: active.id,
      status: active.status,
      startedAt: active.startedAt,
      progress: { ...active.progress },
      scope: active.scope,
    };
  }
  async function start() {
    if (closed) throw Error('插件已停止');
    if (active) return safeActive();
    const controller = new AbortController();
    active = {
      id: Date.now() + '-' + randomUUID(),
      status: 'running',
      startedAt: now(),
      controller,
      scope: '当前配置的本地来源',
      progress: { phase: 'collecting', discovered: 0, processed: 0, skipped: 0 },
    };
    const current = active;
    task = (async () => {
      let report;
      try {
        await atomicJson(join(directory, 'active.json'), safeActive());
        const input = await collect({ signal: controller.signal });
        if (controller.signal.aborted) throw new DOMException('已停止', 'AbortError');
        report = await scan({
          ...input,
          signal: controller.signal,
          onProgress: progress => {
            if (active === current)
              current.progress = { ...current.progress, ...sanitize(progress) };
          },
        });
        report = { ...report, id: current.id, startedAt: current.startedAt, finishedAt: now() };
        if (controller.signal.aborted) report.status = 'cancelled';
      } catch (error) {
        report = {
          schemaVersion: 1,
          ruleVersion: '1.0.0',
          id: current.id,
          startedAt: current.startedAt,
          finishedAt: now(),
          status: controller.signal.aborted ? 'cancelled' : 'partial',
          scope: current.scope,
          coverage: {
            roots: [],
            skipped: [],
            gaps: [
              controller.signal.aborted
                ? '用户或插件卸载停止了扫描，未完成来源未计为已扫描。'
                : '扫描未完成：' + error.message,
            ],
          },
          objects: [],
          issues: [],
          metrics: {},
        };
      }
      report = sanitize(report);
      try {
        await atomicJson(join(reportsDir, report.id + '.json'), report);
        reports.set(report.id, report);
        await atomicJson(join(directory, 'active.json'), {
          id: report.id,
          status: report.status,
          finishedAt: report.finishedAt,
        });
      } catch (e) {
        warn('扫描报告保存失败：' + e.message);
      } finally {
        if (active === current) active = null;
      }
    })();
    return safeActive();
  }
  function page(items, args) {
    const offset = Number.isInteger(args.offset) ? Math.max(0, args.offset) : 0;
    const limit = Number.isInteger(args.limit) ? Math.max(1, Math.min(100, args.limit)) : 50;
    return { items: items.slice(offset, offset + limit), total: items.length, offset, limit };
  }
  async function operate(input = {}) {
    const args = validateOperation(input);

    const action = args.action;
    if (action === 'start') return start();
    if (action === 'cancel') {
      if (!active) return { status: 'idle' };
      active.status = 'cancelling';
      active.controller.abort();
      return safeActive();
    }
    if (action === 'status')
      return {
        active: safeActive(),
        latest: latest() ? summary(latest()) : null,
        warnings: [...warnings],
      };
    if (action === 'history')
      return {
        items: [...reports.values()]
          .map(summary)
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
        warnings: [...warnings],
      };
    if (action === 'capabilities')
      return {
        staticScan: true,
        dynamicReplay: false,
        repair: false,
        restore: false,
        aiAnalysis: false,
        policy: '本地只读；不运行被检代码，不联网，不修改插件或 Skill。',
      };
    if (
      !['report', 'issues', 'objects', 'issue', 'disposition', 'export', 'diagnose'].includes(
        action,
      )
    )
      throw Error('不支持的操作：' + String(action));
    const report = getReport(args.scanId);
    if (action === 'report') {
      const { objects, issues, ...rest } = report;
      return { ...rest, objectCount: objects.length, issueCount: issues.length };
    }
    if (action === 'issues') {
      let items = report.issues.map(i => withDisposition(i, report));
      const query = String(args.query ?? '').toLowerCase();
      if (query) items = items.filter(i => JSON.stringify(i).toLowerCase().includes(query));
      for (const prop of ['severity', 'evidenceLevel', 'disposition'])
        if (args[prop] && args[prop] !== 'all') items = items.filter(i => i[prop] === args[prop]);
      return page(items, args);
    }
    if (action === 'objects') {
      let items = report.objects;
      const query = String(args.query ?? '').toLowerCase();
      if (query) items = items.filter(i => JSON.stringify(i).toLowerCase().includes(query));
      return page(items, args);
    }
    if (action === 'issue') {
      const issue = report.issues.find(i => i.id === args.issueId);
      if (!issue) throw Error('问题单不存在');
      return { item: withDisposition(issue, report) };
    }
    if (action === 'disposition') {
      if (!handledWritable)
        throw Error('处理记录损坏或版本不支持，已保留原件；修复或备份移走该文件后重载插件。');
      if (!dispositions.has(args.state)) throw Error('处理状态无效');
      const issue = report.issues.find(i => i.id === args.issueId);
      if (!issue) throw Error('问题单不存在');
      const key = keyOf(issue, report.ruleVersion);
      const save = async () => {
        const next = {
          ...handled,
          [key]: {
            state: args.state,
            updatedAt: now(),
            ruleId: issue.ruleId,
            ruleVersion: report.ruleVersion,
            scope: issue.scope,
            fingerprint: issue.fingerprint,
          },
        };
        await atomicJson(join(directory, 'dispositions.json'), { schemaVersion: 1, items: next });
        handled = next;
      };
      const pending = writeQueue.then(save);
      writeQueue = pending.catch(() => {});
      await pending;
      return { issueId: issue.id, state: args.state };
    }
    if (action === 'export') {
      if (args.format && !['json', 'markdown'].includes(args.format))
        throw Error('不支持的报告格式');
      const full = { ...report, issues: report.issues.map(i => withDisposition(i, report)) };
      const json = args.format === 'json';
      return {
        filename: `ai-plugin-clinic-${report.id}.${json ? 'json' : 'md'}`,
        mime: json ? 'application/json' : 'text/markdown;charset=utf-8',
        text: json ? JSON.stringify(exportSafe(full), null, 2) : markdownReport(full),
      };
    }
    const symptom = String(args.symptom ?? '').trim();
    const hints = report.issues.filter(i => i.severity !== 'info').slice(0, 8);
    return sanitize({
      kind: 'static-plan',
      symptom,
      observations: hints.map(i => `${i.id}：${i.title}（${i.evidenceLevel}）`),
      hypotheses: hints.map(i => ({
        title: i.title,
        evidence: i.evidence,
        verification:
          i.suggestions?.[0]?.verification ?? '先建立可复现的失败基线，再收集运行证据。',
      })),
      notExecuted: ['未执行故障复现、脚本、模型请求、试修、启停或回退。'],
      limitations: [
        '这些是快照中的候选线索，不代表症状已归因。',
        '请记录期望/实际结果、首次发生时间、复现步骤及最近改动；新会话与旧上下文分别验收。',
        '没有可靠隔离与副作用控制，本机不运行未知插件。',
      ],
    });
  }
  return {
    operate,
    async close() {
      if (closed) return;
      closed = true;
      active?.controller.abort();
      await task;
      await writeQueue;
    },
  };
}
