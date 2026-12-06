---
name: agent-architecture-design
description: Use when designing a new software or AI system, choosing its architecture or deployment shape, resolving cross-module trade-offs, planning a major redesign or migration, or recording architecture decisions and validation criteria.
---

# Agent Architecture Design

Design an architecture that meets the system's actual constraints and can be verified. Treat architecture as decisions about responsibilities, interfaces, state, runtime, and change over time. Load `codebase-design` when the work turns on the design of a particular module interface or seam.

## Inputs

Collect what is available before proposing a structure:

- User goal, primary workflows, expected users, and explicit exclusions.
- Existing system map, entry points, integrations, data stores, deployment environment, and operational practices.
- Constraints such as latency, throughput, availability, privacy, security, cost, team capacity, compatibility, and delivery deadline.
- Known failure modes, migration limits, and the evidence or decisions that must be preserved.

Mark each item as a confirmed requirement, observed fact, assumption, or open question. Inspect the repository, configuration, and runtime entry points when they are available. Do not treat an unverified diagram, screenshot, or proposal as evidence of implemented behavior.

## Method

1. **Frame the decision.** State the system boundary, users and external actors, essential workflows, and the architecture decisions that must be made now. Separate fixed constraints from preferences. Resolve a missing choice yourself when a reversible default preserves the goal. Ask only when no reasonable default exists and the answer changes the architecture materially.

   **Done when** the scope and decision drivers can be stated in a short list and each is labeled by evidence status.

2. **Establish the baseline.** For an existing system, trace the normal entry points and the data/control flow that the change touches. Record relevant interfaces, ownership, deployment shape, dependencies, and operational limits. For a new system, state that no implementation baseline exists and use the requirements as the baseline.

   **Done when** every proposed change can be compared with the current or explicitly absent state.

3. **Set architecture drivers.** Rank the few quality attributes and constraints that govern the decision. Convert vague qualities into observable scenarios, for example which request must complete within what latency under what load, or what data must remain recoverable after which failure. Identify conflicting drivers and who bears each cost.

   **Done when** each top driver has a scenario or a clearly stated qualitative test, and no preference is presented as a hard constraint without evidence.

4. **Create bounded options.** Compare the smallest set of credible structures, including the current structure or a simpler baseline when viable. For each option, show responsibility placement, state ownership, key interfaces, runtime/deployment implications, main failure modes, migration cost, and operational burden. Use a compact decision table when it makes trade-offs easier to inspect.

   **Done when** options differ on a decision that matters and each is assessed against the same ranked drivers.

5. **Choose and define boundaries.** Select the option that best satisfies the ranked drivers at acceptable cost. Describe components or modules by responsibility, authoritative data ownership, allowed dependencies, important interfaces, error behavior, and lifecycle. Place a seam where behavior genuinely varies or must be replaceable. State rejected alternatives and the evidence or assumption behind the choice.

   **Done when** a reader can trace each critical workflow and identify who owns each piece of state and decision.

6. **Design runtime and change.** Specify the relevant request or event flows, synchronization and consistency expectations, timeouts, retries, idempotency, back-pressure, observability, and recovery behavior. Define security and privacy controls at trust boundaries, including identity, authorization, secret handling, and data retention where applicable. For migration, give ordered compatibility, rollout, verification, and rollback steps.

   **Done when** critical success and failure paths have an owner, observable outcome, and recovery or escalation path.

7. **Turn decisions into checks.** Produce architecture views only where they clarify a real decision: a context/container view, a sequence or data-flow view, and a deployment view as needed. Link each view to its assumptions. Record durable choices in an ADR with context, decision, consequences, alternatives, and revisit conditions. Define the smallest validation plan that tests the risky assumptions through real entry points or representative prototypes.

   **Done when** every material decision has a verification method, and the ADR or design record distinguishes chosen facts from unresolved assumptions.

## Selection rules

- Prefer a modular monolith when one deployable unit satisfies the operational and scaling scenarios and independent deployment is not a demonstrated need. Split deployables when isolation, independent scaling, ownership, or release cadence justifies the distributed cost.
- Assign each mutable fact one authoritative owner. Add replicas or derived views only with a freshness, conflict, and repair policy.
- Use synchronous calls when the caller needs an immediate result and coupling is acceptable. Use asynchronous messages for durable handoff, burst absorption, or independent progress, with explicit delivery, ordering, deduplication, and dead-letter behavior.
- Introduce an abstraction when a real variation, test seam, or replacement need exists. Keep one-off indirection out of the design unless it protects a named decision.
- Choose consistency, availability, redundancy, and retention from workflow consequences and recovery objectives. Do not promise numerical service levels without a target and a measurement method.
- Prefer incremental migration when old and new paths can coexist safely. Use a cutover only when coexistence creates unacceptable correctness or security risk and a tested recovery path exists.
- Treat a design as provisional when its decisive inputs are assumptions. State the cheapest experiment or observation that would resolve each one.

## Outputs

Return a concise architecture package suited to the decision:

- Scope and ranked architecture drivers with evidence status.
- Baseline and selected structure, with responsibilities, key interfaces, and state ownership.
- Trade-off table covering credible options and why the chosen one fits.
- Critical runtime, failure, security/privacy, and migration behavior.
- One or more diagrams only when they clarify flows, ownership, or deployment.
- ADR or decision record for durable choices, plus validation checks and unresolved assumptions.

## Acceptance

The design is ready for implementation review when all of the following hold:

- Each stated requirement and top architecture driver maps to a design choice and a check.
- Every critical workflow can be followed across ownership and interfaces without an unexplained handoff.
- State has a clear authority, and consistency and recovery expectations are explicit where they matter.
- The chosen option is compared with credible alternatives using the same criteria, including operating and migration cost.
- Failure paths, security/privacy controls, and rollout or rollback implications are addressed for the changed scope.
- Diagrams, repository observations, and claims are labeled with source or confidence. Open assumptions have owners or resolution tests.
- No diagram or prose claims an implementation exists unless the relevant code or runtime behavior was inspected.
