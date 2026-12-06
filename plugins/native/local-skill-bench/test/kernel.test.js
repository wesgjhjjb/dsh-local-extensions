import { test } from "node:test";
import assert from "node:assert/strict";
import { freezePlan, startExperiment } from "../lib/kernel.js";
import { buildReport } from "../lib/report.js";

const skill = {
  name: "Candidate",
  description: "test",
  fingerprint: "abc",
  body: "Candidate instruction",
  files: [],
  findings: [],
  supported: true,
};
const cases = [
  {
    id: "c1",
    title: "One",
    input: "Calculate",
    instruction: "Return JSON",
    expected: { answer: 42 },
  },
];
const environment = {
  provider: "local",
  model: "demo",
  hostVersion: "1",
  adapter: "test",
};
const budget = {
  maxCalls: 2,
  maxOutputTokens: 100,
  perCallTimeoutMs: 1000,
  totalTimeoutMs: 3000,
};
const makePlan = () =>
  freezePlan({
    skill,
    cases,
    environment,
    budget,
    baseSystem: "Be accurate",
    provenance: { source: "test" },
  });
const response = (text = '{"answer":42}', extra = {}) => ({
  text,
  finishReason: "stop",
  toolCalls: [],
  ...extra,
});

test("freezePlan makes an immutable JSON-only copy and rejects unsafe budgets and duplicate cases", () => {
  const plan = makePlan();
  assert.equal(Object.isFrozen(plan), true);
  assert.equal(Object.isFrozen(plan.cases[0]), true);
  assert.equal(plan.cases[0].expected.answer, 42);
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases: [...cases, cases[0]],
        environment,
        budget,
        baseSystem: "",
        provenance: {},
      }),
    /unique/i,
  );
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases,
        environment,
        budget: { ...budget, maxCalls: Infinity },
        baseSystem: "",
        provenance: {},
      }),
    /budget/i,
  );
});

test("startExperiment isolates paired requests, omits expected answers, and separates spec from standards", async () => {
  const seen = [];
  const run = startExperiment(makePlan(), {
    async execute(request) {
      seen.push(request);
      return response(
        request.group === "candidate"
          ? '{"answer":42} extra prose'
          : '{"answer":41}',
        { usage: { inputTokens: 8, outputTokens: 3 } },
      );
    },
  });
  const result = await run.done;
  assert.equal(result.status, "completed");
  assert.equal(result.records.length, 2);
  assert.equal(new Set(seen.map((request) => request.requestId)).size, 2);
  assert.ok(
    seen.every(
      (request) =>
        !request.prompt.includes('{"answer":42}') && !("expected" in request),
    ),
  );
  const candidate = result.records.find(
    (record) => record.group === "candidate",
  );
  assert.equal(candidate.spec.passed, true);
  assert.equal(candidate.standards.passed, false);
  assert.ok(candidate.workspaceId);
});

test("startExperiment preserves infra failures and missing usage rather than inventing values", async () => {
  const run = startExperiment(makePlan(), {
    async execute(request) {
      if (request.group === "candidate") throw new Error("offline");
      return response();
    },
  });
  const result = await run.done;
  assert.equal(
    result.records.find((record) => record.group === "candidate").status,
    "infra_error",
  );
  assert.equal(
    result.records.find((record) => record.group === "control").usage.status,
    "unknown",
  );
});

test("stop returns promptly when executor ignores abort and records cancellation as unconfirmed", async () => {
  let entered;
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  const run = startExperiment(makePlan(), {
    execute() {
      entered();
      return new Promise(() => {});
    },
  });
  await started;
  run.stop();
  const result = await Promise.race([
    run.done,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("stop hung")), 250),
    ),
  ]);
  assert.equal(result.status, "stopped");
  assert.equal(result.records[0].status, "aborted");
  assert.equal(result.records[0].remoteCancellationConfirmed, false);
});

test("incremental persistence is awaited and output is retained in records", async () => {
  const updates = [];
  const run = startExperiment(
    makePlan(),
    {
      async execute() {
        return response();
      },
    },
    {
      persist: async (result) => {
        await new Promise((resolve) => setTimeout(resolve, 1));
        updates.push(result.records.length);
      },
    },
  );
  const result = await run.done;
  assert.ok(updates.length >= 2);
  assert.ok(
    result.records.every((record) => record.rawOutput === '{"answer":42}'),
  );
});

test("buildReport distinguishes improvement, no effect, regression, and missing coverage conservatively", () => {
  const make = (candidatePass) => {
    const items = Array.from({ length: 5 }, (_, index) => ({
      id: `c${index}`,
    }));
    const rows = items.flatMap((item) => [
      {
        id: `b-${item.id}`,
        caseId: item.id,
        group: "control",
        status: "success",
        spec: { passed: false },
      },
      ...(candidatePass === null
        ? []
        : [
            {
              id: `a-${item.id}`,
              caseId: item.id,
              group: "candidate",
              status: candidatePass ? "success" : "task_failed",
              spec: { passed: candidatePass },
            },
          ]),
    ]);
    return {
      id: "r",
      status: "completed",
      plan: { cases: items, skill: { supported: true }, provenance: {} },
      records: rows,
    };
  };
  assert.equal(buildReport(make(true)).recommendation, "improve");
  assert.equal(buildReport(make(false)).recommendation, "no_effect");
  const regression = make(false);
  for (const record of regression.records.filter(
    (row) => row.group === "control",
  ))
    record.spec.passed = true;
  assert.equal(buildReport(regression).recommendation, "regression");
  assert.equal(buildReport(make(null)).recommendation, "insufficient_evidence");
  const lowCoverage = {
    id: "small",
    status: "completed",
    plan: { cases: [{ id: "c" }], skill: { supported: true }, provenance: {} },
    records: [
      {
        id: "b",
        caseId: "c",
        group: "control",
        status: "success",
        spec: { passed: false },
      },
      {
        id: "a",
        caseId: "c",
        group: "candidate",
        status: "success",
        spec: { passed: true },
      },
    ],
  };
  assert.equal(
    buildReport(lowCoverage).recommendation,
    "insufficient_evidence",
  );
  assert.equal(buildReport(lowCoverage).coverage.low, true);
});

test("buildReport does not claim broad enabled benefit for unsupported or demo evidence", () => {
  const result = {
    id: "demo",
    status: "completed",
    plan: {
      cases: Array.from({ length: 5 }, (_, i) => ({ id: `c${i}` })),
      skill: { supported: false },
      provenance: { demo: true },
    },
    records: [],
  };
  assert.equal(buildReport(result).recommendation, "insufficient_evidence");
  assert.equal(buildReport(result).scope.synthetic, true);
});

test("startExperiment enforces per-call deadlines and preserves late remote completion as unverifiable", async () => {
  const plan = freezePlan({
    skill,
    cases,
    environment,
    budget: { ...budget, perCallTimeoutMs: 20 },
    baseSystem: "Be accurate",
    provenance: {},
  });
  const run = startExperiment(plan, {
    execute: () =>
      new Promise((resolve) => setTimeout(() => resolve(response()), 45)),
  });
  const result = await run.done;
  assert.equal(result.records.length, 2);
  assert.ok(result.records.every((record) => record.status === "unverifiable"));
  assert.equal(result.records[0].rawOutput, null);
});

test("a late executor result cannot overwrite the locally stopped record", async () => {
  let entered;
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  const run = startExperiment(makePlan(), {
    execute() {
      entered();
      return new Promise((resolve) =>
        setTimeout(() => resolve(response()), 30),
      );
    },
  });
  await started;
  run.stop();
  const result = await run.done;
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(result.status, "stopped");
  assert.equal(result.records[0].status, "aborted");
  assert.equal(result.records[0].rawOutput, null);
});

test("kernel treats missing and incomplete finish reasons as non-success and accepts clean JSON arrays", async () => {
  const arrayPlan = freezePlan({
    skill,
    cases: [{ ...cases[0], expected: [1, 2] }],
    environment,
    budget,
    baseSystem: "Be accurate",
    provenance: {},
  });
  const arrayRun = startExperiment(arrayPlan, {
    async execute(request) {
      return {
        text: "[1,2]",
        finishReason: request.group === "control" ? "stop" : undefined,
        toolCalls: [],
      };
    },
  });
  const arrayResult = await arrayRun.done;
  const candidate = arrayResult.records.find(
    (record) => record.group === "candidate",
  );
  assert.equal(candidate.status, "unverifiable");
  assert.equal(candidate.spec.passed, true);
  assert.equal(candidate.standards.passed, true);
  const toolRun = startExperiment(makePlan(), {
    async execute() {
      return response('{"answer":42}', {
        finishReason: "tool-calls",
        toolCalls: [],
      });
    },
  });
  const toolResult = await toolRun.done;
  assert.equal(toolResult.records[0].status, "unverifiable");
});

test("persistence failure settles done as failed and stops further executor calls", async () => {
  let calls = 0;
  const run = startExperiment(
    makePlan(),
    {
      async execute() {
        calls++;
        return response();
      },
    },
    {
      persist: async () => {
        throw new Error("disk full");
      },
    },
  );
  const result = await run.done;
  assert.equal(result.status, "failed");
  assert.match(result.persistenceError, /disk full/);
  assert.equal(calls, 0);
});

test("report excludes synthetic and infra evidence from recommendations and counts evaluable records", () => {
  const records = Array.from({ length: 5 }, (_, index) => [
    {
      id: `b${index}`,
      caseId: `c${index}`,
      group: "control",
      status: "infra_error",
    },
    {
      id: `a${index}`,
      caseId: `c${index}`,
      group: "candidate",
      status: "success",
      spec: { passed: true },
    },
  ]).flat();
  const report = buildReport({
    id: "r",
    status: "completed",
    plan: {
      cases: Array.from({ length: 5 }, (_, i) => ({ id: `c${i}` })),
      skill: { supported: true },
      provenance: { demo: true },
    },
    records,
  });
  assert.equal(report.recommendation, "insufficient_evidence");
  assert.equal(report.coverage.attempted, 10);
  assert.equal(report.coverage.evaluable, 5);
  assert.equal(report.coverage.missing, 5);
});

test("freezePlan rejects non-integer controls and startExperiment rejects a mutated plan", () => {
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases,
        environment: { ...environment, provider: "" },
        budget,
        baseSystem: "",
        provenance: {},
      }),
    /environment/i,
  );
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases,
        environment,
        budget: { ...budget, maxCalls: 1.5 },
        baseSystem: "",
        provenance: {},
      }),
    /budget/i,
  );
  const plan = makePlan();
  assert.throws(
    () =>
      startExperiment({ ...plan, fingerprint: "tampered" }, { execute() {} }),
    /fingerprint|plan/i,
  );
});

test("freezePlan rejects values that JSON cloning would silently change", () => {
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases: [{ ...cases[0], expected: undefined }],
        environment,
        budget,
        baseSystem: "Be accurate",
        provenance: {},
      }),
    /JSON-safe/i,
  );
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases: [{ ...cases[0], expected: Infinity }],
        environment,
        budget,
        baseSystem: "Be accurate",
        provenance: {},
      }),
    /JSON numbers must be finite/i,
  );
});

test("startExperiment rejects plans with JSON-unsafe values before calling the executor", () => {
  const plan = makePlan();
  const unsafe = {
    ...plan,
    cases: [{ ...plan.cases[0], expected: Infinity }],
  };
  let calls = 0;
  assert.throws(
    () =>
      startExperiment(unsafe, {
        execute() {
          calls += 1;
        },
      }),
    /JSON numbers must be finite/i,
  );
  assert.equal(calls, 0);
});

test("startExperiment does not score non-finite JSON output as null", async () => {
  const plan = freezePlan({
    skill,
    cases: [{ ...cases[0], expected: null }],
    environment,
    budget,
    baseSystem: "Be accurate",
    provenance: {},
  });
  const run = startExperiment(plan, {
    async execute() {
      return response("1e400");
    },
  });
  const result = await run.done;
  assert.equal(result.records[0].spec.passed, false);
  assert.equal(result.records[0].standards.passed, false);
  assert.equal(result.records[0].status, "task_failed");
});

test("freezePlan rejects cycles, excessive nesting, negative zero and symbol keys", () => {
  const cyclic = {};
  cyclic.self = cyclic;
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases: [{ ...cases[0], expected: cyclic }],
        environment,
        budget,
        baseSystem: "",
        provenance: {},
      }),
    /cycles/i,
  );

  let nested = {};
  const root = nested;
  for (let index = 0; index < 70; index += 1) {
    nested.next = {};
    nested = nested.next;
  }
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases: [{ ...cases[0], expected: root }],
        environment,
        budget,
        baseSystem: "",
        provenance: {},
      }),
    /depth/i,
  );

  assert.throws(
    () =>
      freezePlan({
        skill,
        cases: [{ ...cases[0], expected: -0 }],
        environment,
        budget,
        baseSystem: "",
        provenance: {},
      }),
    /JavaScript|finite|round-trip/i,
  );

  const symbol = Symbol("hidden");
  const withSymbol = { [symbol]: "value" };
  assert.throws(
    () =>
      freezePlan({
        skill,
        cases: [{ ...cases[0], expected: withSymbol }],
        environment,
        budget,
        baseSystem: "",
        provenance: {},
      }),
    /symbol/i,
  );
});

test("startExperiment rechecks total timeout after persistence before calling executor", async () => {
  const plan = freezePlan({
    skill,
    cases,
    environment,
    budget: { ...budget, totalTimeoutMs: 5, perCallTimeoutMs: 5 },
    baseSystem: "Be accurate",
    provenance: {},
  });
  let calls = 0;
  const run = startExperiment(
    plan,
    {
      async execute() {
        calls += 1;
        return response();
      },
    },
    {
      persist: async (snapshot) => {
        if (snapshot.records[0]?.status === "running") {
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
      },
    },
  );
  const result = await run.done;
  assert.equal(calls, 0);
  assert.equal(result.status, "limited");
  assert.equal(result.stopReason, "total_timeout");
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].status, "unverifiable");
  assert.equal(result.records[0].rawOutput, null);
});
