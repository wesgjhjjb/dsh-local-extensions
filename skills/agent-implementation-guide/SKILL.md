---
name: agent-implementation-guide
description: Use when turning an AI-agent design or product request into a working implementation, including model/tool integration, orchestration, state handling, evaluation, deployment, and debugging agent execution paths.
---

# Agent implementation guide

Turn a bounded agent requirement into a working, observable implementation through the product's normal entry points. Reuse the repository's existing runtime, provider, tool, storage, and test seams. For architecture decisions use `agent-architecture-design`; for runtime collaboration among multiple agents use `multi-agent-system-design`; for conversation or cross-session memory use `agent-memory-design`.

## Inputs

Inspect what is available before changing code:

- User outcome, supported tasks, inputs, outputs, and completion conditions.
- Existing repository structure, entry points, conventions, dependencies, and deployment target.
- Selected model/provider, tools or APIs, credentials mechanism, state store, and permission boundaries.
- Expected failure behavior, latency or cost constraints, and representative examples.
- Existing tests, fixtures, logs, evaluation data, and release checks.

Mark confirmed requirements, observed implementation facts, assumptions, and open questions separately. Inspect actual configuration and APIs when available. A diagram or proposal does not establish that a feature already exists.

## Procedure

1. **Trace the normal path.** Follow one real request from the public entry point through model invocation, tool dispatch, state updates, and final response. Identify the smallest incomplete or incorrect behavior and the interfaces that own it.

   **Done when** the request path and relevant owners are known, or the missing baseline is explicitly recorded for a new project.

2. **Define one vertical slice.** Choose the smallest end-to-end task that proves user value, such as a grounded lookup or a single authorized tool action. Define its input, expected result, failure result, and observable completion signal. Keep broader workflows out until this slice works.

   **Done when** a concrete example can distinguish success from failure through the normal entry point.

3. **Map the execution contract.** Specify the model request, tool schemas, validation, result handling, state transitions, and stop conditions. Separate model-proposed actions from tool-confirmed outcomes. Bound turns or steps, tool calls, time, retries, and any cost budget using product constraints. Make retries safe through idempotency or deduplication where tools can cause side effects.

   **Done when** every model/tool transition has a valid input, expected output, and defined error or stop path.

4. **Build one slice at a time.** Add a failing test or executable check at the public seam, implement the smallest change, and rerun it. Then add the next slice. Reuse existing provider and tool abstractions where they fit. Keep prompts, schemas, adapters, and state handling readable and versionable. Do not duplicate product policy inside prompts when it already has an authoritative source.

   **Done when** each implemented behavior has a check that would fail if that behavior regressed.

5. **Add grounding and permissions.** Retrieve only from authorized sources, preserve source/version metadata, and validate retrieved material before using it. Validate tool arguments server-side, enforce access in the tool or service boundary, and return a clear outcome when evidence or permission is missing. Keep secrets in the established secret mechanism and out of logs, prompts, fixtures, and generated artifacts.

   **Done when** answers can be traced to evidence where required, and every tool action is enforced by the actual permission boundary.

6. **Handle failure and recovery.** Cover provider timeouts, rate limits, malformed model output, missing tools, partial tool success, stale state, cancellation, and exhausted budgets. Return a useful terminal result or a defined retry/handoff path. Persist only the state needed for the promised resume behavior, with ownership and retention rules.

   **Done when** each expected failure reaches a bounded, observable outcome without silently claiming success.

7. **Evaluate representative behavior.** Use versioned examples for ordinary, ambiguous, out-of-scope, adversarial, tool-failure, and recovery cases as appropriate. Measure task completion and evidence correctness alongside latency, cost, and escalation or failure rates. Separate source-reported metrics from measurements produced by this implementation. Compare with a simpler baseline when a complex orchestration path is introduced.

   **Done when** the acceptance criteria are reproducible and the evaluation reports both quality and operational trade-offs.

8. **Prepare the release path.** Run the repository's focused tests and relevant full verification, build the target artifact, and check configuration and migration behavior. Document required environment values, supported tools, operational limits, and rollback or disable steps. Confirm the feature is reachable from its normal product entry point.

   **Done when** the intended artifact passes its checks and a user or operator can invoke and diagnose the feature as documented.

## Selection rules

- Use direct deterministic code for fixed policy, validation, permissions, formatting, and state transitions. Use the model for language interpretation, synthesis, or decisions that genuinely require judgment.
- Prefer a single model/tool loop for a narrow task. Add planning, reflection, retrieval, or multiple agents only when a representative case shows why the added control flow is needed.
- Keep tool schemas narrow, typed, and task-oriented. Return structured errors that let the agent recover without exposing secrets or internal credentials.
- Require fresh authoritative evidence for changing facts. State uncertainty or escalate when the evidence is absent, conflicting, stale, or outside the agent's authority.
- Honor the user's existing authorization and the product's actual policy. A skill should not add redundant approval steps; consequential actions still need the authorization required by the real tool or service boundary.
- Preserve the original conversation or task record when the product requires it. Treat summaries as derived state with source pointers, not as replacements for evidence.
- If evaluation cannot be run against real external services, use explicit fixtures and label the integration as unverified. Do not present mocks or simulations as live-service validation.

## Outputs

Provide the implementation and a concise handoff containing:

- Changed components and the normal entry point used.
- Model, tool, state, and permission contracts that affect operation.
- Tests and evaluation cases run, with actual results.
- Required configuration, known operating limits, and recovery steps.
- Remaining assumptions and integrations that were not exercised.

## Acceptance

The implementation is ready for review when the normal entry point reaches the intended behavior; model and tool contracts are validated; evidence and permissions are enforced at their real boundaries; expected failure paths terminate or recover safely; representative checks cover both success and failure; operational configuration and limits are documented; and every claim about live integration is backed by an actual run or clearly labeled unverified.
