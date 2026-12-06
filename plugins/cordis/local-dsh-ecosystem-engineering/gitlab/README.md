# GitLab CE durable task bridge

Zero-dependency ESM package for Node.js 22+. Importing or creating a bridge does not open a listener, run a task, or send a comment. Host owns the HTTP route, executor and lifecycle.

## Host integration

```js
import { createBridge } from "./gitlab/index.js";
import { createDshExecutor } from "./host/dsh-executor.js";

const bridge = await createBridge({
  stateDir: "/private/project-state/gitlab",
  webhookSecret: process.env.GITLAB_WEBHOOK_SECRET,
  allowedProjectIds: [7],
  allowedUserIds: [9],
  commandPrefix: "/dsh",
  execute: createDshExecutor({ controller, cwd: "/approved/project" }),
  allowOutbound: false,
});

// Host explicitly mounts bridge.handleWebhook(req, res) on its chosen route.
await bridge.runNext({ signal }); // At most one due job; returns boolean.
await bridge.drain({ signal });   // Drain eligible jobs including bounded retries.
// bridge.start();                // Explicitly opt in to continuous processing.
// await bridge.close();          // Host cleanup: abort work, persist, release owner.
```

To enable GitLab REST comments, explicitly set `allowOutbound: true`, a fixed `gitlabUrl` (instance root including any installation subpath), and `apiToken`. This flag controls REST comments only: the injected executor is independently responsible for its model/tool/network permissions. No target URL is taken from the webhook. HTTP redirects are refused. Configure HTTPS for a real GitLab deployment; HTTP exists for loopback tests and trusted local setups. Never put tokens in a checked-in configuration.

## API and data

`await createBridge(options)` requires `stateDir`, a nonempty `webhookSecret`, nonempty numeric `allowedProjectIds` and `allowedUserIds`, and `execute`. IDs compare exactly; strings, usernames and wildcard projects are not accepted. `X-Gitlab-Token` is compared in constant time for equal-length values. Only `X-Gitlab-Event: Note Hook` with `object_kind: note` is admitted. Supported targets are Issue and MergeRequest; non-create actions are ignored. A command must start with the configured token (default `/dsh`) followed by whitespace and a nonempty prompt; `/dshx` is ignored. Leading whitespace is accepted. Configure a distinct bot actor outside the operator allowlist to avoid loops.

`execute(job, { signal })` receives a detached snapshot:

```js
{
  id: "7:42", // project ID + source note ID; independent of delivery headers
  projectId: 7, userId: 9, sourceNoteId: 42,
  targetType: "issue", // or "merge_request"
  issueIid: 3,        // target IID for either resource type
  prompt: "inspect this issue", createdAt: "...",
  status: "running", attempts: 1,
  delivery: { status: "pending", attempts: 0 }
}
```

Executor returns a nonempty string or `{ text, sessionId?, truncated? }`. Only these result fields are persisted; text is bounded by `maxResultChars`, session ID by 256 characters, and truncation is recorded. Treat prompts as untrusted task data. The bridge does not claim the injected executor is a model, nor that it provides an OS sandbox. The Host adapter performs actual Session Controller execution.

Other methods: `listJobs()` and `getJob(id)` return detached snapshots; `retryJob(id)` explicitly resets a known failed execution or known failed delivery. Unknown jobs require reconciliation and cannot be replayed through this method. Execution exceptions store only static, redacted diagnostics. Job prompts/results remain private project data; restrict access to the state directory and Host tools.

Defaults:

| Option | Default | Purpose |
| --- | --- | --- |
| commandPrefix | `/dsh` | Exact command token |
| maxBodyBytes | 1048576 | Webhook body bound |
| requestTimeoutMs | 10000 | Body-read and REST timeout |
| executionTimeoutMs | 60000 | Executor deadline, propagated signal |
| maxJobs | 10000 | Total retained identities, including completed |
| maxResultChars | 16000 | Persisted result and comment text bound |
| maxAttempts | 3 | Separate execution and delivery attempt budgets |
| retryDelayMs | 1000 | Retry delay, honors Retry-After up to 60 seconds |
| allowOutbound | false | Explicit REST-comment opt in |

`fetchImpl` optionally injects a fetch-compatible implementation; production defaults to Node fetch. `runNext` and `drain` accept optional cancellation signals. `drain` does not enable future automatic execution. Only `start()` does that. Concurrent calls share one active worker. Executors must honor cancellation to stop their own side effects; the bridge bounds its wait and marks unconfirmed outcomes unknown.

## Persistence and recovery

Queue snapshots use versioned JSON, file fsync, atomic rename and directory fsync before acknowledging an admitted event. `202` means durably accepted (or duplicate/ignored), not execution success. Concurrent duplicates share the stable project/note identity. State is validated at startup; malformed state fails closed. New admission returns `503` when capacity is full; duplicate identities remain recognized. No history is evicted, so choose retention by moving an audited, stopped bridge to a new state directory intentionally.

An exclusive on-disk owner lock prevents two live bridges from sharing state. A demonstrably dead PID permits stale-owner recovery, serialized with a separate exclusive recovery lock. Invalid/incomplete lock files, PID reuse, or interrupted recovery fail closed: stop all owners and inspect locks before manual repair. Do not place this state on a filesystem without local atomic-create/rename/fsync semantics or share it between hosts/PID namespaces.

State transitions:

- Execution: pending → running → succeeded; safe pre-execution failures can become pending or failed. Cancellation, timeout, generic exceptions, invalid results, `execution-unknown`, and interrupted running state become unknown.
- Delivery: pending → sending → sent, retry, failed, or unknown. Disabled mode persists results without POST. Previously queued delivery is also disabled on restart if outbound is now false.
- Only executor errors declaring both `safeToRetry: true` and `retryable: true` retry automatically, within budget. `execution-unknown` always overrides those flags.
- Received HTTP 429/503 responses retry without rerunning the executor. Other 4xx fail; other 5xx, transport loss, timeout, and interrupted sending become unknown because a POST may already have committed.
- Pending work resumes after explicit run/start. Running and sending never silently replay after restart. Current project/operator policy is rechecked before recovered work runs.

This is durable admission with conservative side-effect reconciliation, not an exactly-once guarantee for external APIs. The comment includes a stable HTML identity marker for human audit. For unknown outcomes, inspect the linked Session and GitLab notes before an operator decides how to reconcile; no automatic unknown reset is exposed.

Webhook responses: 401 token rejection, 403 policy rejection, 400 malformed input/empty command, 405 wrong method, 408 body timeout, 413 oversized body, 503 unavailable/storage/capacity, 202 accepted/duplicate/ignored. Host should additionally configure route access, TLS and connection-level timeouts. Storage errors stop processing and fail new admission closed.

## Verification

```sh
npm --prefix gitlab test
# or from this directory: npm test
```

Tests use real loopback HTTP listeners and real subprocess SIGKILL, temporary disk state and the public bridge API. They cover authentication, both allowlists, prefix boundaries, concurrent duplicate admission, Issue/MR REST paths, API auth, 429/503 retries, permanent rejection and explicit retry, ambiguous disconnect, executor retry safety, cancellation, malformed/oversized/slow input, owner exclusion, restart of pending/running/sending work, capacity and error redaction. They do not call a remote GitLab or model. A deployed GitLab CE instance and real model execution are not verified by this package test suite.
