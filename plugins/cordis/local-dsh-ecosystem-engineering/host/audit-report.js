const HASH = /^[a-f0-9]{64}$/;
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
const PROBE_STATUSES = new Set(['loadable', 'not-loadable', 'unknown', 'load-failed', 'runtime-unknown']);
const ENTRY_STATUSES = new Set(['model-visible', 'user-only', 'shadowed', 'not-in-view', 'absence-unknown', 'runtime-unknown']);
const LIMITATIONS = Object.freeze([
  'Package inspection is a static content check and does not prove installation, Host activation, compatibility, or safety.',
  'Skill loadability does not prove the Skill was invoked or that its behavior succeeded.',
  'This report does not include Skill bodies or raw filesystem paths.',
]);

function boundedString(value, pattern, max = 128) {
  return typeof value === 'string' && value.length <= max && pattern.test(value) ? value : null;
}

function safeCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function projectPackage(input) {
  if (!input || typeof input !== 'object') return { status: 'unavailable' };
  if (input.status === 'denied' || input.status === 'unavailable') return { status: 'unavailable' };
  if (input.status === 'failed' || input.error) return { status: 'failed' };
  if ((input.status !== undefined && input.status !== 'passed') || input.complete === false || input.warnings?.length > 0) return { status: 'unknown' };
  const name = boundedString(input.name, PACKAGE_NAME, 214);
  const version = boundedString(input.version, VERSION, 128);
  const contentSha256 = boundedString(input.contentSha256, HASH, 64);
  const manifestSha256 = boundedString(input.manifestSha256, HASH, 64);
  const fileCount = safeCount(input.fileCount);
  const byteCount = safeCount(input.byteCount);
  if (!name || !version || !contentSha256 || !manifestSha256 || fileCount === null || byteCount === null) return { status: 'unknown' };
  const lifecycleScripts = Array.isArray(input.lifecycleScripts)
    ? input.lifecycleScripts.slice(0, 20).filter(x => typeof x === 'string' && /^[a-z][a-z0-9-]{0,40}$/i.test(x))
    : [];
  return { status: 'passed', source: 'local', name, version, contentSha256, manifestSha256, fileCount, byteCount, lifecycleScripts };
}

function projectRuntime(input) {
  if (!input || typeof input !== 'object' || input.view !== 'calling-agent') {
    const view = input?.view === 'host' ? 'host' : 'unavailable';
    return { status: view === 'host' ? 'unknown' : 'unavailable', view, diskComplete: false, runtimeComplete: null, total: safeCount(input?.total), entries: [], probe: null, warningCount: 0 };
  }
  const runtimeComplete = input.runtimeComplete === true ? true : input.runtimeComplete === false ? false : null;
  const diskComplete = input.diskComplete === true;
  const entries = (Array.isArray(input.entries) ? input.entries : []).slice(0, 100).map(item => {
    const name = boundedString(item?.name, SKILL_NAME, 64);
    if (!name) return null;
    const invocation = item.invocation && typeof item.invocation === 'object' ? {
      modelInvocable: typeof item.invocation.modelInvocable === 'boolean' ? item.invocation.modelInvocable : null,
      userInvocable: typeof item.invocation.userInvocable === 'boolean' ? item.invocation.userInvocable : null,
    } : null;
    return { name, status: ENTRY_STATUSES.has(item.status) ? item.status : 'runtime-unknown', invocation };
  }).filter(Boolean);
  let probe = null;
  if (input.probe && typeof input.probe === 'object') {
    const name = boundedString(input.probe.name, SKILL_NAME, 64);
    probe = { status: PROBE_STATUSES.has(input.probe.status) ? input.probe.status : 'unknown', ...(name ? { name } : {}) };
  }
  const warnings = safeCount(input.warnings?.length) ?? 0;
  const total = safeCount(input.total);
  const truncated = total === null || total !== entries.length || (input.offset ?? 0) !== 0;
  const unresolvedEntries = entries.some(entry => entry.status === 'runtime-unknown' || entry.status === 'absence-unknown');
  const probeFailed = probe && !['loadable', 'not-loadable'].includes(probe.status);
  const status = runtimeComplete === false || truncated || warnings > 0 || unresolvedEntries || probeFailed || input.runtimeError || input.error ? 'partial'
    : runtimeComplete !== true ? (entries.length || probe ? 'partial' : 'unknown')
      : diskComplete ? 'complete' : 'partial';
  return { status, view: 'calling-agent', diskComplete, runtimeComplete, truncated, total, entries, probe, warningCount: warnings };
}

function aggregateStatus(packageInspection, skillRuntime) {
  const stages = [packageInspection.status, skillRuntime.status];
  if (stages.every(x => x === 'unavailable')) return 'unavailable';
  if (stages.some(x => x === 'failed')) return 'partial';
  if (stages.every(x => x === 'passed' || x === 'complete')) return 'complete';
  return 'partial';
}

export function buildAuditReport({ packageInspection, skillRuntime, observedAt = new Date().toISOString() } = {}) {
  const runtime = projectRuntime(skillRuntime);
  const validTime = typeof observedAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(observedAt);
  const report = {
    schemaVersion: 1,
    observedAt: validTime ? observedAt : new Date().toISOString(),
    scope: { plugin: 'plugin-root', skillsRoot: 'skill-root', agentView: runtime.view ?? 'unavailable' },
    packageInspection: projectPackage(packageInspection),
    skillRuntime: runtime,
    limitations: [...LIMITATIONS],
  };
  report.status = aggregateStatus(report.packageInspection, report.skillRuntime);
  if (Buffer.byteLength(JSON.stringify(report)) > 64 * 1024) throw new Error('audit-report-too-large');
  return report;
}

export function renderAuditMarkdown(report) {
  if (Buffer.byteLength(JSON.stringify(report)) > 64 * 1024) throw new Error('audit-report-too-large');
  const lines = [
    '# DSH extension and Skill audit',
    '',
    `Observed: ${report.observedAt}`,
    `Overall status: ${report.status}`,
    '',
    '## Package inspection',
    `Status: ${report.packageInspection.status}`,
    ...(report.packageInspection.name ? [`Package: ${report.packageInspection.name}@${report.packageInspection.version}`, `Content SHA-256: ${report.packageInspection.contentSha256}`, `Files: ${report.packageInspection.fileCount}; bytes: ${report.packageInspection.byteCount}`] : []),
    '',
    '## Current Agent Skill runtime',
    `Status: ${report.skillRuntime.status}; view: ${report.scope.agentView}; diskComplete: ${report.skillRuntime.diskComplete ?? 'unknown'}; runtimeComplete: ${report.skillRuntime.runtimeComplete ?? 'unknown'}`,
    ...report.skillRuntime.entries.map(x => `- ${x.name}: ${x.status}`),
    ...(report.skillRuntime.probe ? [`Probe ${report.skillRuntime.probe.name ?? 'requested Skill'}: ${report.skillRuntime.probe.status}`] : []),
    '',
    '## Limitations',
    ...report.limitations.map(x => `- ${x}`),
  ];
  return lines.join('\n') + '\n';
}
