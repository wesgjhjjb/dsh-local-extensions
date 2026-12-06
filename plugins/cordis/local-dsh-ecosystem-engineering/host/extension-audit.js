import {realpath} from 'node:fs/promises';
import {resolve} from 'node:path';
import {inspectPackage} from '../compatibility/index.js';
import {diagnoseSkills} from './skill-diagnostics.js';
import {createAuditIo} from './audit-io.js';
import {authorizedAuditPath} from './audit-tools.js';
import {buildAuditReport, renderAuditMarkdown} from './audit-report.js';

function abortError(signal) {
  const error = new Error(signal.reason?.name === 'TimeoutError' ? 'Extension audit timed out' : 'Extension audit cancelled');
  error.name = signal.reason?.name === 'TimeoutError' ? 'TimeoutError' : 'AbortError';
  return error;
}

function bounded(operation, signal) {
  if (signal.aborted) return Promise.reject(abortError(signal));
  return new Promise((resolveResult, reject) => {
    const abort = () => reject(abortError(signal));
    signal.addEventListener('abort', abort, {once: true});
    Promise.resolve().then(() => {
      signal.throwIfAborted();
      return operation();
    }).then(resolveResult, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

async function scopedSkillFilesystem(fs, root, signal, resolveHostPaths = true) {
  const required = ['resolve', 'contains', 'listDir', 'stat', 'readText', 'processPath', 'processPathFromHostPath'];
  if (!fs || required.some(name => typeof fs[name] !== 'function')) throw new Error('skill-filesystem-unavailable');
  const canonicalRoot = await realpath(root);
  const mappedRoot = fs.processPathFromHostPath(canonicalRoot);
  if (mappedRoot === undefined) throw new Error('skill-host-mapping-unavailable');
  const rootTarget = await bounded(() => fs.resolve(mappedRoot, {signal}), signal);
  const assertInside = async target => {
    signal.throwIfAborted();
    if (!target || !fs.contains(rootTarget, target)) throw new Error('skill-root-path-denied');
    const hostPath = fs.processPath(target);
    if (typeof hostPath !== 'string' || resolve(hostPath) !== await realpath(hostPath)) throw new Error('skill-canonical-path-required');
    const canonicalTarget = await authorizedAuditPath(hostPath, [canonicalRoot]);
    const mapped = fs.processPathFromHostPath(canonicalTarget);
    if (mapped === undefined) throw new Error('skill-host-mapping-unavailable');
    const verified = await bounded(() => fs.resolve(mapped, {signal}), signal);
    if (!fs.contains(rootTarget, verified) || fs.processPath(verified) !== canonicalTarget) throw new Error('skill-host-mapping-mismatch');
    return target;
  };
  await assertInside(rootTarget);
  if (fs.processPath(rootTarget) !== canonicalRoot) throw new Error('skill-root-mapping-mismatch');
  return {
    async resolve(path, options = {}) {
      // FileSystemSkillProvider supplies Host paths; explicitly translate them.
      const mapped = resolveHostPaths ? fs.processPathFromHostPath(resolve(path)) : path;
      if (mapped === undefined) throw new Error('skill-host-mapping-unavailable');
      return assertInside(await bounded(() => fs.resolve(mapped, {...options, signal}), signal));
    },
    async listDir(target) {
      await assertInside(target);
      const entries = await bounded(() => fs.listDir(target, signal), signal);
      for (const entry of entries) await assertInside(entry.target);
      return entries;
    },
    async stat(target) { return bounded(async () => fs.stat(await assertInside(target), signal), signal); },
    async readText(target) {
      if (typeof fs.readBytes !== 'function') throw new Error('skill-bounded-read-unavailable');
      const bytes = await bounded(async () => fs.readBytes(await assertInside(target), signal, 1024 * 1024), signal);
      if (bytes.byteLength > 1024 * 1024) throw new Error('skill-read-too-large');
      return new TextDecoder().decode(bytes);
    },
    processPathFromHostPath(path) { signal.throwIfAborted(); return fs.processPathFromHostPath(path); },
    async readBytes(target, _operationSignal, maxBytes) {
      if (typeof fs.readBytes !== 'function') throw new Error('skill-byte-read-unavailable');
      return bounded(async () => fs.readBytes(await assertInside(target), signal, maxBytes), signal);
    },
    processPath(target) { signal.throwIfAborted(); return fs.processPath(target); },
  };
}

function renderResult(report) {
  const result = {json: report, markdown: renderAuditMarkdown(report)};
  if (Buffer.byteLength(JSON.stringify(result)) > 64 * 1024) throw new Error('audit-output-too-large');
  return result;
}

function fixedUnavailable() {
  const report = buildAuditReport({packageInspection: {status: 'denied'}, skillRuntime: null});
  return renderResult(report);
}

async function runAudit({ctx, config, args, exec}) {
  const signal = exec.signal;
  signal.throwIfAborted();
  const agent = exec.agent;
  let io;
  try { io = createAuditIo(ctx, exec); } catch { return fixedUnavailable(); }
  if (!io || !agent?.ctx?.get) return fixedUnavailable();
  const roots = config.auditRoots ?? [];
  const authorize = async value => {
    try { return await bounded(() => authorizedAuditPath(value, roots), signal); }
    catch { signal.throwIfAborted(); return null; }
  };
  const [packageDirectory, skillRoot] = await Promise.all([authorize(args.directory), authorize(args.skillRoot)]);
  let packageInspection = {status: 'denied'};
  if (packageDirectory) {
    try {
      const scopedFs = await scopedSkillFilesystem(agent.ctx.get('fs'), packageDirectory, signal, false);
      const packageIo = createAuditIo(ctx, {...exec, agent: {ctx: {get: key => key === 'fs' ? scopedFs : agent.ctx.get(key)}}});
      packageInspection = await bounded(() => inspectPackage(packageDirectory, {fs: packageIo}), signal);
    }
    catch { signal.throwIfAborted(); packageInspection = {status: 'unavailable'}; }
  }
  let runtime = null;
  if (skillRoot) {
    try {
      const presets = ctx.get('agentPresets');
      const workingDirectory = presets?.serviceFor(agent, 'workingDirectory');
      const registry = presets?.serviceFor(agent, 'skills');
      const originalFs = agent.ctx.get('fs');
      if (workingDirectory?.ensure && registry && originalFs) {
        const cwd = await bounded(() => workingDirectory.ensure(agent, signal), signal);
        const scopedFs = await scopedSkillFilesystem(originalFs, skillRoot, signal);
        runtime = await bounded(() => diagnoseSkills({
          ctx: {get: key => key === 'fs' ? scopedFs : agent.ctx.get(key)},
          registry: {
            snapshot: options => bounded(() => registry.snapshot(options), signal),
            get: (...options) => bounded(() => registry.get(...options), signal),
          },
          cwd, scope: agent, signal, roots: [skillRoot],
          probeName: args.probeName, limit: 200, offset: 0,
        }), signal);
      }
    } catch { signal.throwIfAborted(); runtime = {view: 'unavailable'}; }
  }
  const report = buildAuditReport({packageInspection, skillRuntime: runtime});
  return renderResult(report);
}

export async function buildExtensionAudit({ctx, config = {}, args = {}, exec = {}}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Audit deadline', 'TimeoutError')), 15000);
  const signal = exec.signal ? AbortSignal.any([exec.signal, controller.signal]) : controller.signal;
  try {
    return await bounded(() => runAudit({ctx, config, args, exec: {...exec, signal}}), signal);
  } catch {
    if (signal.aborted) throw abortError(signal);
    return fixedUnavailable();
  } finally { clearTimeout(timer); }
}
