# Session Guard

A DSH 0.2.2-rc.1 Cordis bundle that adds an advisory risk warning below the Web composer. It reads the public `sessionStats` and `contextPressure` projections. The optional handoff action inserts a prompt into the current draft so the user can review and submit it.

## Install

Install this directory as a Cordis bundle in the target Web profile using the DSH Plugin Manager, then enable the `@local/session-guard` plugin row. The default DSH Web composition provides the `sessionStats` Host projection and the base `contextPressure` projection. In another composition, missing projections stay unknown and do not trigger their corresponding warning.

The full Statistics view is separate. To enable it, use **Web Plugins → Experimental plugins → More → Developer Tools**. Session Guard does not depend on Inspector diagnostics and does not add another Statistics view.

## Warning behavior

The composer warning appears when either known condition is met.

- `sessionStats.steps` is at least 80 closed steps for the whole log.
- `contextPressure.pressureTokens / contextPressure.contextWindow` is at least 0.75 for the latest reported pressure and window.

Missing or invalid projections are treated as unknown, not zero. Context-pressure fields are last-known values rather than an atomic route snapshot. During a model switch, pressure can briefly be paired with another route's window. Treat this signal as an estimate, not a gate or a prediction of host memory use.

The **Prepare handoff** button uses the public revision-guarded composer insertion actions. It inserts a bilingual handoff request at the current selection and leaves the draft for the user to review and submit. The plugin never submits automatically. When `/compact` is available, the warning mentions it as another explicit user action.

## Append-only log boundary

This bundle only reads projections. It does not open or scan the raw log, append events, truncate, delete, or rewrite session logs. Inserting a handoff prompt changes only the unsent composer draft. The log remains the Host's append-only source of truth.

Session Guard mitigates long-session risk with an early warning and a handoff prompt. It does not fix core log retention, log virtualization, or Web history paging. It does not guarantee that the current session will remain responsive.

## Development checks

Run from this directory.

- `npm run build` regenerates `client.js` from the tested helpers and `client.template.js`.
- `npm test` runs the threshold and handoff tests.
- `npm run self-check` verifies the bundle manifest, locale metadata, icon, projection bindings, generated client, and tests.
