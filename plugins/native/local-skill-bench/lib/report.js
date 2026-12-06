const evaluableStatuses = new Set(["success", "task_failed"]);

export function buildReport(result) {
  const records = result.records ?? [];
  const cases = result.plan?.cases ?? [];
  const counts = (group) => {
    const rows = records.filter((record) => record.group === group);
    const evaluable = rows.filter((record) =>
      evaluableStatuses.has(record.status),
    );
    return {
      attempts: rows.length,
      evaluable: evaluable.length,
      missing: rows.length - evaluable.length,
      specPasses: evaluable.filter((record) => record.spec?.passed === true)
        .length,
      standardsPasses: evaluable.filter(
        (record) => record.standards?.passed === true,
      ).length,
    };
  };
  const byCase = new Map();
  for (const record of records) {
    if (!byCase.has(record.caseId)) byCase.set(record.caseId, {});
    byCase.get(record.caseId)[record.group] = record;
  }
  let wins = 0,
    ties = 0,
    losses = 0;
  for (const pair of byCase.values()) {
    if (
      !evaluableStatuses.has(pair.candidate?.status) ||
      !evaluableStatuses.has(pair.control?.status)
    )
      continue;
    const c = pair.candidate.spec?.passed,
      b = pair.control.spec?.passed;
    if (typeof c !== "boolean" || typeof b !== "boolean") continue;
    if (c === b) ties++;
    else if (c) wins++;
    else losses++;
  }
  const expectedCalls = cases.length * 2;
  const attempted = records.length;
  const evaluable = records.filter((record) =>
    evaluableStatuses.has(record.status),
  ).length;
  const missingCoverage = Math.max(0, expectedCalls - evaluable);
  const unsupported = result.plan?.skill?.supported === false;
  const synthetic = Boolean(result.plan?.provenance?.demo);
  const lowCoverage = cases.length < 5;
  const completePairs =
    cases.length > 0 &&
    cases.every((item) => {
      const pair = byCase.get(item.id);
      return (
        evaluableStatuses.has(pair?.control?.status) &&
        evaluableStatuses.has(pair?.candidate?.status)
      );
    });
  let recommendation = "insufficient_evidence";
  if (
    !missingCoverage &&
    !lowCoverage &&
    !unsupported &&
    !synthetic &&
    completePairs &&
    result.status === "completed"
  ) {
    if (wins > losses) recommendation = "improve";
    else if (wins < losses) recommendation = "regression";
    else recommendation = "no_effect";
  }
  const reasons = [];
  if (synthetic) reasons.push("synthetic_demo_evidence");
  if (unsupported) reasons.push("unsupported_skill");
  if (lowCoverage) reasons.push("fewer_than_five_cases");
  if (missingCoverage) reasons.push("missing_or_non_evaluable_records");
  if (result.status !== "completed")
    reasons.push(`run_status_${result.status}`);
  return {
    id: result.id,
    status: result.status,
    recommendation,
    reasons,
    scope: {
      supported: !unsupported,
      cases: cases.length,
      synthetic,
      planFingerprint: result.plan?.fingerprint ?? null,
      sourcePath: result.plan?.skill?.sourcePath ?? null,
    },
    spec: {
      control: counts("control"),
      candidate: counts("candidate"),
      paired: { wins, ties, losses },
    },
    standards: {
      controlPasses: counts("control").standardsPasses,
      candidatePasses: counts("candidate").standardsPasses,
    },
    coverage: {
      expectedCalls,
      attempted,
      evaluable,
      completedRecords: records.length,
      missing: missingCoverage,
      low: lowCoverage,
      missingCaseIds: cases
        .filter((item) => {
          const pair = byCase.get(item.id);
          return (
            !evaluableStatuses.has(pair?.control?.status) ||
            !evaluableStatuses.has(pair?.candidate?.status)
          );
        })
        .map((item) => item.id),
    },
    evidence: records.map((record) => ({
      recordId: record.id,
      caseId: record.caseId,
      group: record.group,
      status: record.status,
      rawOutput: record.rawOutput,
      expected: record.expected,
      error: record.error,
    })),
    usage: records.map((record) => ({ recordId: record.id, ...record.usage })),
    costs: {
      status: "unknown",
      currency: null,
      total: null,
      reason: "Billing data is unavailable at the local evidence boundary.",
    },
  };
}

export function renderMarkdown(result) {
  const report = buildReport(result);
  const lines = [
    "# Skill Bench Report",
    "",
    `- Run: ${result.id}`,
    `- Status: ${result.status}`,
    `- Recommendation: ${report.recommendation}`,
    `- Reasons: ${report.reasons.join(", ") || "none"}`,
    `- Frozen scope: ${report.scope.cases} cases; plan ${report.scope.planFingerprint ?? "unknown"}; source ${report.scope.sourcePath ?? "unknown"}`,
    `- Paired spec results: ${report.spec.paired.wins} wins, ${report.spec.paired.ties} ties, ${report.spec.paired.losses} losses`,
    `- Coverage: ${report.coverage.attempted} attempted, ${report.coverage.evaluable} evaluable, ${report.coverage.missing} missing`,
    `- Missing case IDs: ${report.coverage.missingCaseIds.join(", ") || "none"}`,
    `- Cost: unknown (${report.costs.reason})`,
    "",
    "## Records",
    "",
  ];
  for (const record of result.records ?? [])
    lines.push(
      `### ${record.caseId} / ${record.group}`,
      "",
      `- Record: ${record.id}`,
      `- Status: ${record.status}`,
      `- Finish reason: ${record.finishReason ?? "missing"}`,
      `- Spec: ${record.spec?.passed === undefined ? "unknown" : record.spec.passed ? "pass" : "fail"}`,
      `- Standards: ${record.standards?.passed === undefined ? "unknown" : record.standards.passed ? "pass" : "fail"}`,
      `- Error: ${record.error ?? "none"}`,
      "- Expected:",
      "```json",
      JSON.stringify(record.expected, null, 2),
      "```",
      "- Raw output:",
      "```text",
      record.rawOutput ?? "",
      "```",
      "",
    );
  return lines.join("\n");
}
