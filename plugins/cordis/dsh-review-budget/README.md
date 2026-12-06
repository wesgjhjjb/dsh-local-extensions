# DSH Auto Review budget guard

This Cordis bundle installs a front-of-waterfall `llm/stream` gate for `purpose: 'auto-review'`. It limits admitted Auto Review requests per session before provider dispatch, forwards each allowed stream exactly once, and records usage chunks when the stream finishes normally. Use `/review-budget` to inspect process-local counts and reported provider usage.

## Limits

The default ceiling is 100 requests per session and 512 simultaneously tracked live sessions per process. Configure `maxRequestsPerSession` and `maxTrackedSessions` on the `@local/dsh-review-budget` plugin row. Requests for new sessions fail closed only while all tracking slots are occupied. When DSH emits `session/disposed`, that session's counters are removed and its slot can be reused. Restart also clears counters.

This is a request-count guard, not a token or currency hard cap. Usage reporting depends on the provider emitting a valid usage chunk. Missing usage, failed streams, and aborted streams are classified as unknown. Reported token fields are diagnostics and must not be interpreted as billed dollars. No pricing table is bundled.

Install this directory as a Cordis bundle in the target Host and enable the `@local/dsh-review-budget` row. Run `npm run verify` before installation. Version 0.1.6 subscribes to `session/disposed` through the public Cordis `ctx.on` API. Tests cover startup with a real Cordis Context and SessionStore, capacity release on disposal, and lifecycle cleanup. Packaging does not install or reload a Profile.
