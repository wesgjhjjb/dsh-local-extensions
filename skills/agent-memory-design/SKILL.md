---
name: agent-memory-design
description: Use when designing or reviewing an AI agent's conversation context, history summarization or compaction, persistent cross-session memory, memory retrieval or updates, or tenant/user/session isolation and retention. Trigger for long-session continuity, memory architecture, and preventing cross-user context leakage.
---

# Agent memory design

Design memory as a controlled path from current evidence to future context. Keep the active conversation, compressed summaries, and persistent memory distinct so each has an explicit purpose, lifetime, and access boundary.

## Inputs

Collect the available requirements and evidence:

- Agent tasks, expected session length, tools, and continuity needs.
- Context-window or latency budgets, if known.
- Existing transcript, summary, memory store, retrieval interface, or data schema.
- Identity model and isolation boundaries, such as user, tenant, project, and session.
- Consent, retention, deletion, privacy, and regulatory requirements.
- Known failures, evaluation examples, and operational constraints.

Mark unknowns as unknown. Do not infer a storage or retention policy from a product name.

## Procedure

1. **Map information by lifetime.** Put immediate instructions, recent turns, and active task state in working context. Put older but still task-relevant history in a sourced summary. Put only reusable cross-session information in persistent memory. Keep the original transcript as the evidence source when policy and storage permit it.
2. **Define the memory record.** For each stored item, specify its content, source, timestamp, owner or scope, confidence or status, expiry or review rule, and deletion path. Separate observed facts, user-stated preferences, decisions, and hypotheses. Preserve uncertainty and provenance.
3. **Set privacy and isolation boundaries.** Define the authenticated identity and scope required for every read and write. Enforce tenant and user filters in storage and retrieval. Keep session-only information session-bound unless a policy explicitly permits promotion. Minimize collected content, exclude credentials and unnecessary sensitive details, and honor consent, retention, and deletion requirements.
4. **Design context assembly.** Select current system and task instructions first, then recent turns needed to resolve references and state, then relevant summaries or memories. Rank retrieved memories by scope, recency, relevance, confidence, and expiry. Include provenance with each item so the agent can distinguish recollection from current evidence.
5. **Design compression.** When context approaches its budget, preserve the current goal, constraints, decisions and their rationale, unresolved questions, commitments, tool results with source pointers, and next actions. Remove repetition and stale details. Do not convert an inference into a fact or discard a disagreement without recording it.
6. **Design promotion and updates.** Promote an item to persistent memory only when it is useful beyond the current task and permitted by policy. Prefer a small, editable fact or preference over a transcript dump. On updates, reconcile with existing records, retain provenance, mark superseded claims, and avoid silently overwriting conflicting evidence.
7. **Define failure behavior.** Specify what happens when memory is unavailable, stale, contradictory, expired, or inaccessible. Continue from verified current context where possible, disclose uncertainty when it affects the answer, and ask for confirmation only when a missing fact changes a consequential action.
8. **Evaluate the lifecycle.** Test retrieval relevance, summary fidelity, stale-memory handling, update consistency, deletion, and isolation with adversarial cross-user and cross-tenant cases. Measure the behavior at the public read/write and context-assembly interfaces.

## Selection rules

- Use **working context** for instructions and active-turn state that must be immediately available.
- Use a **summary** for older conversation needed to continue the same task. Keep it traceable to source turns or artifacts.
- Use **persistent memory** for permitted, durable facts or preferences likely to improve future sessions. Avoid storing transient task details by default.
- Treat a summary as a lossy index, not as the original evidence. Reopen source material when exact wording, attribution, or disputed details matter.
- Prefer scoped retrieval over broad retrieval. If identity or scope cannot be verified, do not retrieve or write personal memory.
- When records conflict, preserve both sources and their dates or statuses until evidence resolves the conflict.

## Outputs

Deliver a memory design that includes:

- A lifecycle map for working context, summaries, source history, and persistent memory.
- The record schema and provenance requirements.
- Read/write authorization and isolation rules.
- Context selection, compression, promotion, update, expiry, and deletion procedures.
- Failure behavior and an evaluation plan with measurable checks.

## Acceptance

The design is ready when every memory class has a purpose, scope, source, lifetime, and access rule; compression preserves active work and uncertainty; persistent updates are auditable and recoverable from conflicts; deletion and expiry are testable; and tests demonstrate that one identity cannot retrieve another identity's memory. Report any privacy, retention, or identity requirement that remains unspecified.
