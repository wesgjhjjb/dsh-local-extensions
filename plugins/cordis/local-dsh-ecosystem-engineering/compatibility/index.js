import { readFile, mkdir, mkdtemp, rm, realpath, lstat, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { resolve, join, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

async function fingerprint(directory, fs) {
  const hash = createHash('sha256');
  let files = 0, bytes = 0;
  async function visit(relative) {
    const path = join(directory, relative);
    const stat = await fs.lstat(path);
    if (stat.isSymbolicLink()) throw new Error('Symbolic links are not accepted: ' + relative);
    if (stat.isDirectory()) {
      for (const name of (await fs.readdir(path)).sort()) await visit(join(relative, name));
    } else if (stat.isFile()) {
      if (++files > 10000 || bytes + stat.size > 64 * 1024 * 1024) throw new Error('Local package inspection exceeds 10000 files / 64 MiB');
      const content = await fs.readFile(path);
      if ((bytes += Buffer.byteLength(content)) > 64 * 1024 * 1024) throw new Error('Local package inspection exceeds 64 MiB after read');
      hash.update(JSON.stringify([relative, content.length])); hash.update(content);
    } else throw new Error('Unsupported filesystem entry: ' + relative);
  }
  await visit('');
  return { contentSha256: hash.digest('hex'), fileCount: files, byteCount: bytes };
}
const exact = '(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)(?:-[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?';
const versionPattern = new RegExp('^' + exact + '$');
const namePattern = /^(?:@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9._-]*)$/;
const registryPattern = new RegExp('^((?:@[a-z0-9][a-z0-9._-]*/)?[a-z0-9][a-z0-9._-]*)@(' + exact + ')$');
const phases = ['inspection', 'installation', 'loading', 'functional', 'uninstallation'];
const now = () => new Date().toISOString();
const errorText = error => String(error?.message ?? error).slice(0, 2048);
const boundedText = buffer => new TextDecoder().decode(Buffer.from(buffer.toString('utf8')).subarray(0, buffer.length), { stream: true });

/** Static manifest/spec inspection; never imports or installs a package. */
export async function inspectPackage(packageSpec, { expectedVersion, fs = { readFile, lstat, readdir, realpath } } = {}) {
  if (typeof packageSpec !== 'string' || !packageSpec || packageSpec.length > 4096) throw new TypeError('packageSpec must be a bounded nonempty string');
  if (expectedVersion !== undefined && !versionPattern.test(expectedVersion)) throw new TypeError('expectedVersion must be exact');
  const match = registryPattern.exec(packageSpec);
  if (match) {
    if (expectedVersion && expectedVersion !== match[2]) throw new Error('Version mismatch');
    return { source: 'registry', spec: packageSpec, name: match[1], version: match[2], verified: 'spec-only' };
  }
  if (!isAbsolute(packageSpec) && !packageSpec.startsWith('./') && !packageSpec.startsWith('../')) throw new TypeError('Use name@exact.version or an explicit local directory path');
  const inputPath = resolve(packageSpec);
  if ((await fs.lstat(inputPath)).isSymbolicLink()) throw new Error('Symbolic link package root is not accepted');
  const directory = await fs.realpath(inputPath);
  const digest = await fingerprint(directory, fs);
  const manifestBytes = await fs.readFile(join(directory, 'package.json'));
  const manifest = JSON.parse(manifestBytes.toString());
  if (!namePattern.test(manifest.name ?? '') || !versionPattern.test(manifest.version ?? '')) throw new Error('Local manifest needs valid name and exact version');
  if (expectedVersion && manifest.version !== expectedVersion) throw new Error('Version mismatch');
  return { source: 'local', spec: directory, name: manifest.name, version: manifest.version, ...digest, manifestSha256: createHash('sha256').update(manifestBytes).digest('hex'), verified: 'manifest-and-content', lifecycleScripts: Object.keys(manifest.scripts ?? {}).filter(key => /^(preinstall|install|postinstall|prepare|preprepare|postprepare)$/.test(key)) };
}

function runProcess(command, args, { cwd, timeoutMs, maxOutputBytes, signal }) {
  const startedAt = now();
  if (signal?.aborted) return Promise.resolve({ status: 'cancelled', startedAt, finishedAt: now(), stdout: '', stderr: '', outputTruncated: false, exitCode: null });
  return new Promise(resolveResult => {
    let child;
    let reason;
    let timer;
    let killTimer;
    let bytes = 0;
    let outputTruncated = false;
    const chunks = { stdout: [], stderr: [] };
    const capture = stream => data => {
      const available = Math.max(0, maxOutputBytes - bytes);
      if (data.length > available) outputTruncated = true;
      if (available) chunks[stream].push(data.subarray(0, available));
      bytes += Math.min(available, data.length);
    };
    const kill = sig => {
      try { if (process.platform !== 'win32') process.kill(-child.pid, sig); else child.kill(sig); } catch { /* Process may already have exited. */ }
    };
    const stop = status => {
      if (reason) return;
      reason = status;
      kill('SIGTERM');
      killTimer = setTimeout(() => kill('SIGKILL'), 150);
    };
    const abort = () => stop('cancelled');
    let finished = false;
    const finish = (exitCode, processSignal, error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer); clearTimeout(killTimer);
      signal?.removeEventListener('abort', abort);
      // End residual members in this process group, including inherited pipe holders.
      if (child?.pid) kill('SIGKILL');
      resolveResult({ status: reason ?? (error || exitCode !== 0 ? 'failed' : 'passed'), startedAt, finishedAt: now(), command, args, exitCode, signal: processSignal, stdout: boundedText(Buffer.concat(chunks.stdout)), stderr: boundedText(Buffer.concat(chunks.stderr)), outputTruncated, ...(error ? { error: errorText(error) } : {}) });
    };
    try {
      child = spawn(command, args, { cwd, detached: process.platform !== 'win32', shell: false, stdio: ['ignore', 'pipe', 'pipe'], env: { ...Object.fromEntries(['PATH', 'SystemRoot', 'WINDIR', 'COMSPEC', 'PATHEXT'].filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]])), HOME: cwd, USERPROFILE: cwd, TMPDIR: cwd, TMP: cwd, TEMP: cwd, npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false', npm_config_cache: join(cwd, '.npm-cache') } });
      child.stdout.on('data', capture('stdout')); child.stderr.on('data', capture('stderr'));
      child.on('error', error => finish(null, null, error));
      child.on('exit', () => { if (child.pid) kill('SIGKILL'); });
      child.on('close', (code, sig) => finish(code, sig));
      timer = setTimeout(() => stop('timed_out'), timeoutMs);
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
    } catch (error) { finish(null, null, error); }
  });
}

/** Execute third party code only when allowExternalCodeExecution is exactly true. */
export async function runCompatibility(options = {}) {
  const { packageSpec, expectedVersion, targetDshVersion, allowExternalCodeExecution = false, allowLifecycleScripts = false, probe, timeoutMs = 10000, maxOutputBytes = 16384, signal, fs, workRoot = join(tmpdir(), 'dsh-compatibility') } = options;
  if (targetDshVersion !== undefined && (typeof targetDshVersion !== 'string' || !targetDshVersion.trim() || targetDshVersion.length > 128)) throw new TypeError('targetDshVersion must be a nonempty string of at most 128 characters');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 10 || timeoutMs > 600000) throw new TypeError('timeoutMs must be 10..600000');
  if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 64 || maxOutputBytes > 1048576) throw new TypeError('maxOutputBytes must be 64..1048576');
  if (probe && (typeof probe.exportName !== 'string' || !probe.exportName || !Array.isArray(probe.args ?? []))) throw new TypeError('probe needs exportName and JSON args array');
  if (probe && Buffer.byteLength(JSON.stringify(probe)) > 65536) throw new TypeError('probe exceeds 64 KiB');
  const report = { schemaVersion: 1, startedAt: now(), status: 'not_executed', environment: { node: process.version, platform: process.platform, arch: process.arch }, isolation: { osSandbox: false, temporaryWorkspace: true, warning: 'Subprocesses run with the current user permissions and network access. Temporary directories and timeouts are not an OS sandbox.' }, stages: phases.map(stage => ({ stage, status: 'skipped', reason: 'Not reached' })) };
  report.coverage = { loading: 'node-esm-import', dshActivation: 'not-tested', transitiveDependencies: 'not-locked' };
  if (targetDshVersion !== undefined) report.environment.targetDshVersion = { version: targetDshVersion, source: 'caller-supplied', verified: false };
  const record = (stage, data) => { const item = report.stages.find(item => item.stage === stage); if (data.status !== 'skipped') delete item.reason; return Object.assign(item, data); };
  try {
    report.package = await inspectPackage(packageSpec, { expectedVersion, fs });
    record('inspection', { status: 'passed', startedAt: report.startedAt, finishedAt: now() });
  } catch (error) {
    record('inspection', { status: 'failed', startedAt: report.startedAt, finishedAt: now(), error: errorText(error) });
    report.status = 'failed'; report.finishedAt = now(); return report;
  }
  if (allowExternalCodeExecution !== true) {
    record('installation', { reason: 'Requires allowExternalCodeExecution: true' });
    report.finishedAt = now(); return report;
  }
  let workspace;
  const execute = (command, args, cleanup = false) => runProcess(command, args, { cwd: workspace, timeoutMs, maxOutputBytes, signal: cleanup ? undefined : signal });
  try {
    if (signal?.aborted) { record('installation', { status: 'cancelled', reason: 'Aborted before installation' }); report.status = 'cancelled'; return report; }
    await mkdir(workRoot, { recursive: true });
    workspace = await mkdtemp(join(resolve(workRoot), 'check-'));
    report.workspace = workspace;
    report.lifecycleScriptsAllowed = allowLifecycleScripts === true;
    const install = await execute('npm', ['install', ...(allowLifecycleScripts === true ? [] : ['--ignore-scripts']), '--prefix', workspace, '--install-links', '--no-audit', '--no-fund', '--package-lock=false', '--', report.package.source === 'local' ? 'file:' + report.package.spec : report.package.spec]);
    record('installation', install);
    if (install.status !== 'passed') { report.status = install.status; return report; }
    const installedRoot = join(workspace, 'node_modules', report.package.name);
    const installed = JSON.parse(await readFile(join(installedRoot, 'package.json'), 'utf8'));
    if (installed.name !== report.package.name || installed.version !== report.package.version) {
      record('installation', { status: 'failed', error: 'Installed package identity/version differs from inspected package' }); report.status = 'failed'; return report;
    }
    report.package.installedVersion = installed.version;
    report.package.installedManifestSha256 = createHash('sha256').update(await readFile(join(installedRoot, 'package.json'))).digest('hex');
    report.package.installedContentSha256 = (await fingerprint(installedRoot, { readFile, lstat, readdir })).contentSha256;
    const worker = join(workspace, 'compatibility-worker.mjs');
    await (await import('node:fs/promises')).writeFile(worker, await readFile(fileURLToPath(new URL('./worker.js', import.meta.url))));
    const load = await execute(process.execPath, [worker, workspace, report.package.name, 'load']);
    record('loading', load);
    if (load.status !== 'passed') { report.status = load.status; return report; }
    if (probe) {
      const result = await execute(process.execPath, [worker, workspace, report.package.name, JSON.stringify(probe)]);
      record('functional', result);
      report.status = result.status;
    } else { record('functional', { reason: 'No functional probe specified; loading does not prove functionality' }); report.status = 'partial'; }
  } catch (error) {
    const current = report.stages.find(item => item.stage !== 'uninstallation' && item.status === 'skipped');
    if (current) Object.assign(current, { status: 'failed', error: errorText(error) });
    report.status = 'failed';
    report.error = errorText(error);
  } finally {
    if (workspace) {
      record('uninstallation', await execute('npm', ['uninstall', '--ignore-scripts', '--prefix', workspace, '--no-audit', '--no-fund', '--', report.package.name], true));
      try { await rm(workspace, { recursive: true, force: true }); report.cleanup = { status: 'passed' }; }
      catch (error) { report.cleanup = { status: 'failed', error: errorText(error) }; }
      if (report.stages[4].status !== 'passed' || report.cleanup.status !== 'passed') report.status = 'failed';
    }
    report.finishedAt = now();
  }
  return report;
}

export const runVerification = runCompatibility;
