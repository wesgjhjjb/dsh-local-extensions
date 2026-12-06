import { timingSafeEqual } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const copy = value => structuredClone(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const safeSessionId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const errorText = error => ['Body too large','Body timeout'].includes(error?.message) ? error.message : 'Operation outcome uncertain; reconcile using secure executor or GitLab logs';

/** Durable, single-owner GitLab CE note-command bridge. Does not listen or start itself. */
export async function createBridge(options = {}) {
  const { stateDir, webhookSecret, allowedProjectIds, allowedUserIds, execute, sessionIdFor,
    commandPrefix = '/dsh', allowOutbound = false, gitlabUrl, apiToken,
    fetchImpl = globalThis.fetch, maxBodyBytes = 1048576, requestTimeoutMs = 10000,
    maxAttempts = 3, retryDelayMs = 1000, executionTimeoutMs = 60000,
    maxJobs = 10000, maxResultChars = 16000 } = options;
  if (!stateDir || typeof webhookSecret !== 'string' || !webhookSecret || typeof execute !== 'function')
    throw new TypeError('stateDir, nonempty webhookSecret and execute are required');
  if (sessionIdFor !== undefined && typeof sessionIdFor !== 'function') throw new TypeError('sessionIdFor must be a synchronous identity function');
  for (const list of [allowedProjectIds, allowedUserIds])
    if (!Array.isArray(list) || !list.length || !list.every(positive)) throw new TypeError('Nonempty numeric project and actor allowlists required');
  if (typeof commandPrefix !== 'string' || !commandPrefix.trim() || /\s/.test(commandPrefix)) throw new TypeError('commandPrefix must be one nonempty token');
  if (![maxBodyBytes, requestTimeoutMs, maxAttempts, executionTimeoutMs, maxJobs, maxResultChars].every(positive) || !Number.isSafeInteger(retryDelayMs) || retryDelayMs < 0) throw new TypeError('Invalid limits');
  let base;
  if (allowOutbound) {
    base = new URL(gitlabUrl);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash || !apiToken) throw new TypeError('Explicit GitLab URL and API token required');
    base = base.href.replace(/\/$/, '');
  }
  const dir = resolve(stateDir);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const lockPath = join(dir, 'owner.lock');
  let lock;
  try { lock = await open(lockPath, 'wx', 0o600); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const owner = JSON.parse(await readFile(lockPath, 'utf8'));
    try { process.kill(owner.pid, 0); throw new Error('stateDir already owned by a live process'); }
    catch (probe) { if (probe.code !== 'ESRCH') throw probe; }
    // Serialize stale-lock recovery so competing restarts cannot unlink a new owner.
    const recoveryPath = join(dir, 'recovery.lock');
    const recovery = await open(recoveryPath, 'wx', 0o600);
    try {
      const current = JSON.parse(await readFile(lockPath, 'utf8'));
      if (current.pid !== owner.pid) throw new Error('Owner changed during recovery; retry opening bridge');
      await unlink(lockPath);
      lock = await open(lockPath, 'wx', 0o600);
    } finally { await recovery.close(); await unlink(recoveryPath); }
  }
  await lock.writeFile(JSON.stringify({ pid: process.pid })); await lock.sync();
  const file = join(dir, 'queue.json');
  let jobs = [], closed = false, started = false, active, pump, fatal;
  const abort = new AbortController();
  let serial = Promise.resolve();
  const mutate = fn => {
    const operation = serial.then(() => { if (fatal) throw fatal; return fn(); });
    serial = operation.catch(() => {});
    return operation;
  };
  async function persist() {
    try {
    const handle = await open(file + '.tmp', 'w', 0o600);
    try { await handle.writeFile(JSON.stringify({ version: 1, jobs })); await handle.sync(); }
    finally { await handle.close(); }
    await rename(file + '.tmp', file);
    const directory = await open(dir, 'r');
    try { await directory.sync(); } finally { await directory.close(); }
    } catch (error) { fatal = error; throw error; }
  }
  try {
    try {
      const saved = JSON.parse(await readFile(file, 'utf8'));
      if (saved.version !== 1 || !Array.isArray(saved.jobs) || saved.jobs.some(j =>
        !j || typeof j.id !== 'string' || !positive(j.projectId) || !positive(j.userId) ||
        !positive(j.sourceNoteId) || j.id !== j.projectId + ':' + j.sourceNoteId || !positive(j.issueIid) ||
        !['issue','merge_request'].includes(j.targetType) || typeof j.prompt !== 'string' || !j.prompt.trim() ||
        !Number.isSafeInteger(j.attempts) || j.attempts < 0 ||
        (j.execution !== undefined && (!j.execution || typeof j.execution !== 'object' || Array.isArray(j.execution) || Object.keys(j.execution).length !== 1 || !safeSessionId(j.execution.sessionId))) ||
        !['pending','running','succeeded','failed','unknown'].includes(j.status) ||
        !j.delivery || !Number.isSafeInteger(j.delivery.attempts) || j.delivery.attempts < 0 ||
        !['pending','sending','sent','disabled','retry','failed','unknown'].includes(j.delivery.status) ||
        (j.status === 'succeeded' && typeof j.result?.text !== 'string')) ||
        new Set(saved.jobs.map(j => j.id)).size !== saved.jobs.length) throw new Error('Invalid queue state');
      jobs = saved.jobs;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    for (const job of jobs) {
      if (job.status === 'running') { job.status = 'unknown'; job.error = 'Interrupted execution: reconcile before retry'; }
      if (job.delivery.status === 'sending') { job.delivery.status = 'unknown'; job.delivery.error = 'Interrupted POST: reconcile before retry'; }
    }
    await persist();
  } catch (error) { await lock.close(); await unlink(lockPath); throw error; }
  function eligible(job) {
    return job.status === 'pending' || (job.status === 'succeeded' && ['pending','retry'].includes(job.delivery.status));
  }
  async function work(job, signal) {
    if (!allowedProjectIds.includes(job.projectId) || !allowedUserIds.includes(job.userId)) {
      await mutate(async () => { job.status = 'failed'; job.error = 'Current allowlist denies persisted job'; job.delivery.status = 'disabled'; await persist(); });
      return;
    }
    if (job.status === 'pending') {
      await mutate(async () => {
        if (sessionIdFor) {
          const sessionId = sessionIdFor(copy(job));
          if (!safeSessionId(sessionId)) throw new TypeError('sessionIdFor returned an invalid session identity');
          job.execution = { sessionId };
        }
        job.status = 'running'; job.attempts++; await persist();
      });
      try {
        const executionSignal = AbortSignal.any([signal, AbortSignal.timeout(executionTimeoutMs)]);
        executionSignal.throwIfAborted();
        let onAbort;
        const interrupted = new Promise((_, reject) => {
          onAbort = () => reject(executionSignal.reason);
          executionSignal.addEventListener('abort', onAbort, { once: true });
        });
        let result;
        try { result = await Promise.race([Promise.resolve().then(() => execute(copy(job), { signal: executionSignal })), interrupted]); }
        finally { executionSignal.removeEventListener('abort', onAbort); }
        const normalized = typeof result === 'string' ? { text: result } : result;
        if (!normalized || typeof normalized.text !== 'string' || !normalized.text.trim()) throw new Error('Executor returned no confirmed text');
        await mutate(async () => { job.result = { text: normalized.text.slice(0, maxResultChars), truncated: normalized.truncated === true || normalized.text.length > maxResultChars, ...(typeof normalized.sessionId === 'string' ? {sessionId: normalized.sessionId.slice(0, 256)} : {}) }; job.status = 'succeeded'; job.delivery.status = allowOutbound ? 'pending' : 'disabled'; await persist(); });
      } catch (error) {
        await mutate(async () => {
          job.error = errorText(error);
          if (safeSessionId(error?.sessionId)) job.execution = { sessionId: error.sessionId };
          const safe = error?.safeToRetry === true && error?.code !== 'execution-unknown';
          job.status = safe && error?.retryable === true && job.attempts < maxAttempts && !closed ? 'pending' : safe ? 'failed' : 'unknown';
          job.nextAttemptAt = Date.now() + retryDelayMs;
          await persist();
        });
      }
    }
    if (closed || job.status !== 'succeeded' || !['pending','retry'].includes(job.delivery.status)) return;
    if (!allowOutbound) {
      await mutate(async () => { job.delivery.status = 'disabled'; await persist(); });
      return;
    }
    await mutate(async () => { job.delivery.status = 'sending'; job.delivery.attempts++; await persist(); });
    try {
      const resource = job.targetType === 'issue' ? 'issues' : 'merge_requests';
      const url = base + '/api/v4/projects/' + job.projectId + '/' + resource + '/' + job.issueIid + '/notes';
      const response = await fetchImpl(url, {
        method: 'POST', redirect: 'error',
        headers: { 'PRIVATE-TOKEN': apiToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: job.result.text.slice(0, maxResultChars) + '\n\n<!-- dsh-bridge:' + job.id + ' -->' }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(requestTimeoutMs)])
      });
      // A received rejection is known; transport loss after POST is ambiguous.
      await response.body?.cancel();
      await mutate(async () => {
        job.delivery.httpStatus = response.status;
        if (response.ok) job.delivery.status = 'sent';
        else if ([429, 503].includes(response.status) && job.delivery.attempts < maxAttempts) {
          job.delivery.status = 'retry';
          const retry = response.headers.get('retry-after');
          const ms = retry && /^\d+$/.test(retry) ? Number(retry) * 1000 : retry ? Date.parse(retry) - Date.now() : retryDelayMs;
          job.nextAttemptAt = Date.now() + Math.min(60000, Math.max(retryDelayMs, Number.isFinite(ms) ? ms : retryDelayMs));
        } else job.delivery.status = response.status >= 500 && ![429,503].includes(response.status) ? 'unknown' : 'failed';
        await persist();
      });
    } catch (error) {
      await mutate(async () => { job.delivery.status = 'unknown'; job.delivery.error = errorText(error); await persist(); });
    }
  }
  function runNext({ signal: callerSignal } = {}) {
    if (closed) return Promise.reject(new Error('Bridge closed'));
    if (fatal) return Promise.reject(fatal);
    if (active) return active.then(() => false);
    const operation = (async () => {
      await serial;
      const job = jobs.find(j => eligible(j) && (j.nextAttemptAt ?? 0) <= Date.now());
      if (!job) return false;
      const signal = callerSignal ? AbortSignal.any([abort.signal, callerSignal]) : abort.signal;
      signal.throwIfAborted();
      await work(job, signal); return true;
    })();
    active = operation;
    operation.finally(() => { if (active === operation) active = undefined; }).catch(() => {});
    return operation;
  }
  function kick() {
    if (!started || closed || pump) return;
    pump = (async () => {
      while (!closed) {
        if (await runNext()) continue;
        const pending = jobs.filter(eligible);
        if (!pending.length) break;
        const next = Math.min(...pending.map(j => j.nextAttemptAt ?? 0));
        await delay(Math.max(1, next - Date.now()), undefined, { signal: abort.signal });
      }
    })().catch(error => { if (!closed) fatal = error; }).finally(() => { pump = undefined; });
  }
  function reply(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); }
  async function handleWebhook(req, res) {
    let timer;
    try {
      if (closed || fatal) return reply(res, 503, { error: 'Bridge unavailable' });
      if (req.method !== 'POST') return reply(res, 405, { error: 'POST required' });
      const token = req.headers['x-gitlab-token'];
      const expected = Buffer.from(webhookSecret);
      const actual = Buffer.from(typeof token === 'string' ? token : '');
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return reply(res, 401, { error: 'Invalid webhook token' });
      const chunks = []; let size = 0;
      const body = await Promise.race([
        (async () => { for await (const chunk of req) { size += chunk.length; if (size > maxBodyBytes) throw Object.assign(new Error('Body too large'), { status: 413 }); chunks.push(chunk); } return Buffer.concat(chunks).toString('utf8'); })(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('Body timeout'), { status: 408 })), requestTimeoutMs); })
      ]);
      clearTimeout(timer);
      let event;
      try { event = JSON.parse(body); } catch { return reply(res, 400, { error: 'Invalid JSON' }); }
      if (!event || typeof event !== 'object' || Array.isArray(event)) return reply(res,400,{error:'Invalid event'});
      if (!allowedProjectIds.includes(event.project?.id) || !allowedUserIds.includes(event.user?.id)) return reply(res, 403, { error: 'Project or actor not allowed' });
      const attrs = event.object_attributes;
      if (req.headers['x-gitlab-event'] !== 'Note Hook' || event.object_kind !== 'note' || (attrs?.action && attrs.action !== 'create')) return reply(res, 202, { ignored: true });
      const type = attrs?.noteable_type;
      const iid = type === 'Issue' ? event.issue?.iid : type === 'MergeRequest' ? event.merge_request?.iid : undefined;
      if (!positive(attrs?.id) || !positive(iid) || typeof attrs.note !== 'string') return reply(res, 400, { error: 'Malformed note target' });
      const note = attrs.note.trimStart();
      if (!note.startsWith(commandPrefix) || (note.length > commandPrefix.length && !/\s/.test(note[commandPrefix.length]))) return reply(res, 202, { ignored: true });
      const prompt = note.slice(commandPrefix.length).trim();
      if (!prompt) return reply(res, 400, { error: 'Empty command' });
      const id = event.project.id + ':' + attrs.id;
      const duplicate = await mutate(async () => {
        if (closed) throw new Error('Bridge closed');
        if (jobs.some(j => j.id === id)) return true;
        if (jobs.length >= maxJobs) throw new Error('Queue capacity reached');
        jobs.push({ id, projectId: event.project.id, userId: event.user.id, sourceNoteId: attrs.id,
          targetType: type === 'Issue' ? 'issue' : 'merge_request', issueIid: iid, prompt,
          createdAt: new Date().toISOString(), status: 'pending', attempts: 0,
          delivery: { status: 'pending', attempts: 0 } });
        try { await persist(); } catch (error) { jobs.pop(); throw error; }
        return false;
      });
      reply(res, 202, { id, duplicate }); kick();
    } catch (error) {
      if (!res.headersSent && !res.destroyed) reply(res, error.status ?? 503, { error: error.status ? errorText(error) : 'Bridge unavailable' });
    } finally { clearTimeout(timer); }
  }
  return {
    handleWebhook, runNext,
    start() { if (closed) throw new Error('Bridge closed'); started = true; kick(); },
    async drain({ signal: callerSignal } = {}) {
      if (closed) throw new Error('Bridge closed');
      const signal = callerSignal ? AbortSignal.any([abort.signal, callerSignal]) : abort.signal;
      while (jobs.some(eligible)) {
        signal.throwIfAborted();
        if (await runNext({ signal })) continue;
        if (fatal) throw fatal;
        const pending = jobs.filter(eligible);
        if (!pending.length) break;
        const next = Math.min(...pending.map(j => j.nextAttemptAt ?? 0));
        await delay(Math.max(1, next - Date.now()), undefined, { signal });
      }
    },
    listJobs() { return copy(jobs); },
    getJob(id) { return copy(jobs.find(job => job.id === id)); },
    async retryJob(id) {
      await mutate(async () => {
        const job = jobs.find(j => j.id === id);
        if (closed || !job || job.status === 'unknown' || job.delivery.status === 'unknown' || job.status === 'running' || job.delivery.status === 'sending') throw new Error('Job unavailable or requires reconciliation');
        if (job.status === 'failed') { job.status = 'pending'; job.attempts = 0; }
        else if (job.status === 'succeeded' && job.delivery.status === 'failed') { job.delivery.status = 'pending'; job.delivery.attempts = 0; }
        else throw new Error('Job is not retryable');
        job.nextAttemptAt = 0; await persist();
      }); kick();
    },
    async close() {
      if (closed) return;
      closed = true; abort.abort(new Error('Bridge closed'));
      try { await pump; await active; await serial; }
      finally { await lock.close(); await unlink(lockPath); }
    }
  };
}
