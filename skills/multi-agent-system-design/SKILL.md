---
name: multi-agent-system-design
description: Use when designing a product or runtime in which multiple AI agents collaborate, delegate work, share or hand off state, or operate tools; choose agent roles, topology, coordination, memory, permissions, and evaluation for a multi-agent system.
---

# Multi-Agent System Design

Design the collaboration mechanism around the task and its observable outcome. A multi-agent system includes multiple model-driven workers or decision-makers interacting at runtime. A team of agents temporarily helping with one coding task is a delegation workflow. Load `dispatching-parallel-agents` for that workflow, and use this skill when the runtime system itself needs multiple agents.

## Inputs

Gather the following from the request, existing product, and available evidence:

- User outcome, task classes, expected workload, and quality bar.
- Existing single-agent or deterministic baseline and its measured limitations.
- Agent capabilities, model/provider constraints, tools, data sources, and human oversight points.
- Latency, cost, concurrency, reliability, privacy, security, and audit requirements.
- What state must persist between steps or sessions, and which actions can affect external systems.

Label facts, measurements, assumptions, and unknowns. Inspect actual tool contracts, permissions, runtime limits, and system behavior where available. Treat demonstrations, screenshots, and marketing descriptions as leads until directly verified.

## Method

1. **Define the work and outcome.** Break the user goal into task classes, identify input/output contracts, and define success, failure, and escalation outcomes. Establish a single-agent or deterministic baseline where practical. State which subtasks require judgment, independent evidence, parallel progress, or separate permissions.

   **Done when** the benefit expected from multiple agents is concrete and measurable against a baseline or explicit acceptance test.

2. **Choose the topology.** Select the smallest topology that covers the task:
   - A single agent for serial reasoning with shared context and one decision owner.
   - A fixed pipeline for stable, ordered stages with explicit handoffs.
   - A coordinator with specialists for dynamic task decomposition, integration, or quality gates.
   - Peer collaboration only when agents need mutual negotiation and no single coordinator can make the required decisions cleanly.
   - A shared workspace or blackboard when agents need to contribute artifacts; use it with clear ownership and conflict rules.

   Draw the message, artifact, and control paths. Identify who creates tasks, who may revise or reject results, and where a human decision is required.

   **Done when** every path to a final result has a named decision owner and a bounded route to completion.

3. **Specify roles and contracts.** Give each agent a narrow responsibility, required inputs, permitted tools/data, output schema or report format, completion criteria, and escalation condition. Define coordinator duties separately from worker duties. Avoid overlapping authority over final decisions unless an explicit adjudication rule resolves disagreement.

   **Done when** each role can be dispatched from its contract alone and its result is consumable by the next step.

4. **Design decomposition and coordination.** Define how the system detects independent subtasks, dependencies, shared files or state, and tasks that must remain serial. Specify dispatch conditions, concurrency limits, ordering, join conditions, timeouts, cancellation, retry policy, duplicate-work handling, conflict resolution, and how partial results are integrated. Keep task instructions self-contained and include only context needed to produce the contracted output.

   **Done when** the system can explain why a task was delegated, when it waits, and how it proceeds after success, disagreement, timeout, or partial failure.

5. **Design state and communication.** Choose direct messages, durable task records, event streams, or shared artifacts according to retention and replay needs. Define the authoritative record, identifiers, versioning, provenance, freshness, write ownership, and merge rules. Separate instructions from untrusted agent-produced content and source data. Preserve enough lineage to trace a final claim or action to its inputs and producer.

   **Done when** concurrent updates and resumed work have deterministic interpretation, and a reviewer can trace important outputs to evidence.

6. **Set permissions and human control.** Give each role only the tools, data, and action scope needed for its contract. Define approval or handoff gates for consequential external actions, sensitive data access, and uncertain actions. Make tool results and retrieved content data to evaluate rather than authority to redefine the system's instructions. Record action identity and outcome where auditability is required.

   **Done when** each consequential action has an explicit permission path, accountable actor, and user-visible completion signal.

7. **Plan recovery and evaluation.** Specify behavior for model/tool failure, malformed output, conflicting conclusions, coordinator loss, duplicate delivery, exhausted budget, and human cancellation. Set limits for wall time, tokens or cost, retries, and concurrent work. Evaluate representative tasks against the baseline using task quality, factual support, completion rate, latency, cost, and recovery behavior. Include ablations or a simpler baseline to verify that extra agents earn their coordination overhead.

   **Done when** each known failure has a recovery or terminal outcome, and evaluation can show which task classes benefit or regress.

## Selection rules

- Use one agent when work is tightly coupled, context must remain unified, or delegation overhead exceeds independent progress.
- Use a deterministic pipeline when stages and handoffs are stable. Add a model-driven coordinator only when decomposition or routing needs judgment.
- Parallelize only tasks with independent inputs and outputs, no shared mutable state, and a merge rule. Keep dependent steps ordered and give shared writes a single owner or explicit conflict protocol.
- Use specialist roles when narrower context, different tools, or separated permissions improves quality or accountability. Keep roles together when specialization adds handoffs without a measurable gain.
- Choose a coordinator topology when one authority can assign, integrate, and resolve failures. Choose peer coordination only with a concrete need for mutual negotiation and an explicit way to terminate disagreement.
- Use ephemeral context for one-run scratch work. Persist state when later sessions must resume or decisions require audit, with defined retention, provenance, and correction behavior.
- Make retries idempotent or deduplicated when tasks can create side effects. Route uncertain or consequential actions through a human-controlled gate defined by the product's policy.
- Increase concurrency only while measured latency or throughput improves within quality, cost, and rate constraints. Do not infer quality from the number of agents or agreement alone.

## Outputs

Produce a design package proportionate to the system:

- Task classes, outcome contracts, baseline, and expected benefit.
- Topology diagram or concise interaction map with roles and decision ownership.
- Role contracts, task/result schemas, state model, and coordination rules.
- Tool/data permissions, human gates, provenance, and audit expectations.
- Failure, cancellation, retry, budget, and recovery behavior.
- Evaluation plan with representative cases, baseline comparisons, and acceptance thresholds or a method to set them.
- Explicit assumptions, unresolved decisions, and the experiment or evidence needed to resolve each.

## Acceptance

The design is ready for implementation review when all of the following hold:

- Multi-agent use has a stated advantage over a single agent or deterministic baseline for identified task classes.
- Every agent has a bounded responsibility, input and output contract, completion condition, tool scope, and escalation path.
- Task dependencies, concurrency, handoffs, integration, disagreement, and shared-state conflicts have explicit rules.
- Persistent state has an authority, retention policy, ownership, and provenance sufficient for the required resume and audit behavior.
- Retries, cancellation, malformed results, partial failure, and coordinator failure reach defined outcomes without uncontrolled duplicate side effects.
- Permissions and human gates cover consequential actions, and the user can distinguish a proposed action from a completed one.
- Evaluation measures quality and evidence alongside latency and cost, compares a relevant baseline, and covers failure cases.
- Each claim about existing runtime capability is tied to inspected code, configuration, tool output, or a clearly labeled external source. Unverified visual material is not represented as authoritative source text.
