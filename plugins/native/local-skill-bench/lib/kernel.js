import { createHash, randomUUID } from "node:crypto";
import { buildReport } from "./report.js";
import { serializeJsonData } from "./json-data.js";

const jsonCopy = (value) => JSON.parse(JSON.stringify(value));
const deepFreeze = (value) => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};
const stable = (value) =>
  Array.isArray(value)
    ? `[${value.map(stable).join(",")}]`
    : value && typeof value === "object"
      ? `{${Object.keys(value)
          .sort()
          .map((key) => `${JSON.stringify(key)}:${stable(value[key])}`)
          .join(",")}}`
      : JSON.stringify(value);
const planPayload = (plan) => ({
  skill: plan.skill,
  cases: plan.cases,
  environment: plan.environment,
  budget: plan.budget,
  baseSystem: plan.baseSystem,
  provenance: plan.provenance ?? {},
});

export function freezePlan({
  skill,
  cases,
  environment,
  budget,
  baseSystem,
  provenance,
}) {
  if (
    !skill ||
    typeof skill.body !== "string" ||
    !Array.isArray(cases) ||
    !cases.length ||
    !environment ||
    !budget ||
    typeof baseSystem !== "string"
  )
    throw new TypeError("Invalid plan input");
  if (
    typeof environment.provider !== "string" ||
    !environment.provider.trim() ||
    typeof environment.model !== "string" ||
    !environment.model.trim()
  )
    throw new TypeError("Invalid environment provider/model");
  if (
    cases.some(
      (c) =>
        !c ||
        typeof c.id !== "string" ||
        !c.id.trim() ||
        typeof c.input !== "string" ||
        typeof c.instruction !== "string" ||
        !("expected" in c),
    ) ||
    new Set(cases.map((c) => c.id)).size !== cases.length
  )
    throw new TypeError(
      "Cases require unique ids, input, instruction, and expected JSON",
    );
  const limits = {
    maxCalls: [1, 40],
    maxOutputTokens: [1, 8192],
    perCallTimeoutMs: [1, 120000],
    totalTimeoutMs: [1, 600000],
  };
  for (const [key, [min, max]] of Object.entries(limits))
    if (
      !Number.isInteger(budget[key]) ||
      budget[key] < min ||
      budget[key] > max
    )
      throw new RangeError(`Invalid budget ${key}`);
  if (budget.maxCalls < cases.length * 2)
    throw new RangeError(
      "Budget maxCalls cannot cover both groups for every case",
    );
  const payload = {
    skill,
    cases,
    environment,
    budget,
    baseSystem,
    provenance: provenance ?? {},
  };
  const serialized = serializeJsonData(payload);
  if (serialized.length > 120_000)
    throw new RangeError("Plan input exceeds 120000 characters");
  const data = JSON.parse(serialized);
  const fingerprint = createHash("sha256").update(stable(data)).digest("hex");
  return deepFreeze({
    ...data,
    id: randomUUID(),
    fingerprint,
    createdAt: new Date().toISOString(),
  });
}

function extractJson(text) {
  const trimmed = text.trim();
  try {
    const value = JSON.parse(trimmed);
    serializeJsonData(value);
    return { value, clean: true };
  } catch {}
  for (let start = 0; start < trimmed.length; start++) {
    if (!"[{".includes(trimmed[start])) continue;
    for (let end = trimmed.length; end > start; end--) {
      try {
        const value = JSON.parse(trimmed.slice(start, end));
        serializeJsonData(value);
        return { value, clean: false };
      } catch {}
    }
  }
  return { value: undefined, clean: false };
}

export function startExperiment(
  inputPlan,
  executor,
  { onUpdate = () => {}, persist = async () => {} } = {},
) {
  if (!inputPlan || typeof inputPlan !== "object" || Array.isArray(inputPlan))
    throw new TypeError("Invalid plan input");
  const serializedPlan = serializeJsonData(inputPlan);
  if (!executor || typeof executor.execute !== "function")
    throw new TypeError("executor.execute is required");
  if (
    stable(planPayload(inputPlan)) !== stable(planPayload({ ...inputPlan })) ||
    createHash("sha256")
      .update(stable(planPayload(inputPlan)))
      .digest("hex") !== inputPlan.fingerprint
  )
    throw new TypeError("Plan fingerprint is invalid");
  const plan = deepFreeze(JSON.parse(serializedPlan));
  const startedAt = new Date().toISOString();
  const result = {
    id: randomUUID(),
    plan,
    status: "running",
    records: [],
    startedAt,
    endedAt: null,
  };
  let stopped = false;
  let settled = false;
  let activeController;
  let activeTimer;
  let finish;
  const done = new Promise((resolve) => {
    finish = resolve;
  });
  const settle = () => {
    if (!settled) {
      settled = true;
      finish(jsonCopy(result));
    }
  };
  const persistFailure = (error) => {
    if (settled) return;
    stopped = true;
    activeController?.abort();
    if (activeTimer) clearTimeout(activeTimer);
    result.status = "failed";
    result.persistenceError = String(error?.message ?? error);
    result.endedAt ??= new Date().toISOString();
    settle();
  };
  let sequence = Promise.resolve();
  const save = () => {
    const snapshot = jsonCopy(result);
    sequence = sequence
      .then(() => persist(snapshot))
      .then(() => onUpdate(jsonCopy(snapshot)))
      .catch((error) => {
        persistFailure(error);
        throw error;
      });
    return sequence;
  };
  const stop = () => {
    if (stopped || result.status !== "running") return;
    stopped = true;
    result.status = "stopped";
    result.stopReason = "user_stop";
    activeController?.abort();
    if (activeTimer) clearTimeout(activeTimer);
    const record = result.records.at(-1);
    if (record?.status === "running") {
      record.status = "aborted";
      record.endedAt = new Date().toISOString();
      record.remoteCancellationConfirmed = false;
      record.error = "Stopped locally; remote cancellation is unconfirmed.";
    }
    result.endedAt = new Date().toISOString();
    save()
      .catch(() => {})
      .finally(settle);
  };
  (async () => {
    const started = Date.now();
    let calls = 0;
    try {
      outer: for (let index = 0; index < plan.cases.length; index++) {
        const item = plan.cases[index];
        for (const group of index % 2
          ? ["candidate", "control"]
          : ["control", "candidate"]) {
          if (stopped) break outer;
          if (calls >= plan.budget.maxCalls) {
            result.stopReason = "call_cap";
            break outer;
          }
          if (Date.now() - started >= plan.budget.totalTimeoutMs) {
            result.stopReason = "total_timeout";
            break outer;
          }
          calls++;
          const record = {
            id: randomUUID(),
            requestId: randomUUID(),
            workspaceId: randomUUID(),
            caseId: item.id,
            group,
            status: "running",
            startedAt: new Date().toISOString(),
            rawOutput: null,
            expected: jsonCopy(item.expected),
            usage: { status: "unknown" },
          };
          result.records.push(record);
          await save();
          if (stopped) break outer;
          const remaining = plan.budget.totalTimeoutMs - (Date.now() - started);
          if (remaining <= 0) {
            result.stopReason = "total_timeout";
            record.status = "unverifiable";
            record.error = "Total timeout reached before execution.";
            record.endedAt = new Date().toISOString();
            await save();
            break outer;
          }
          const controller = new AbortController();
          activeController = controller;
          try {
            const timeout = new Promise((_, reject) => {
              activeTimer = setTimeout(
                () => {
                  controller.abort();
                  reject(new Error("Call timed out"));
                },
                Math.max(1, Math.min(plan.budget.perCallTimeoutMs, remaining)),
              );
            });
            const response = await Promise.race([
              executor.execute({
                group,
                caseId: item.id,
                requestId: record.requestId,
                system: `${plan.baseSystem}${group === "candidate" ? `\n\n${plan.skill.body}` : ""}`,
                prompt: `${item.instruction}\n\n${item.input}`,
                environment: jsonCopy(plan.environment),
                maxOutputTokens: plan.budget.maxOutputTokens,
                signal: controller.signal,
              }),
              timeout,
            ]);
            clearTimeout(activeTimer);
            activeTimer = undefined;
            if (stopped) break outer;
            record.rawOutput =
              typeof response?.text === "string" ? response.text : "";
            if (response?.usage && typeof response.usage === "object")
              record.usage = { status: "known", ...jsonCopy(response.usage) };
            record.finishReason = response?.finishReason ?? null;
            record.toolCalls = Array.isArray(response?.toolCalls)
              ? response.toolCalls
              : [];
            record.providerMetadata = response?.providerMetadata ?? null;
            const parsed = extractJson(record.rawOutput);
            const reason = response?.finishReason;
            if (response?.error && typeof response.error === "object")
              record.error = {
                code: String(response.error.code ?? "provider_error"),
                message: String(response.error.message ?? "Provider error"),
              };
            if (reason === "error" || response?.error) {
              record.spec = undefined;
              record.standards = undefined;
            } else {
              record.spec = {
                passed:
                  parsed.value !== undefined &&
                  stable(parsed.value) === stable(item.expected),
              };
              const clean = parsed.clean && !record.toolCalls.length;
              record.standards = {
                passed: clean,
                violations: clean
                  ? []
                  : [
                      "Output must be one clean JSON value with no extra prose or tool calls.",
                    ],
              };
            }
            record.status =
              reason === "error" || response?.error
                ? "infra_error"
                : reason === "aborted"
                  ? "aborted"
                  : reason === "max-tokens"
                    ? "unverifiable"
                    : reason === "tool-calls"
                      ? "unverifiable"
                      : reason === "stop"
                        ? record.spec?.passed
                          ? "success"
                          : "task_failed"
                        : "unverifiable";
          } catch (error) {
            clearTimeout(activeTimer);
            activeTimer = undefined;
            if (!stopped) {
              const failed = error?.response ?? error;
              record.status = /timed out/.test(String(error))
                ? "unverifiable"
                : "infra_error";
              record.error = String(error?.message ?? error);
              if (typeof failed?.text === "string")
                record.rawOutput = failed.text;
              if (failed?.usage && typeof failed.usage === "object")
                record.usage = { status: "known", ...jsonCopy(failed.usage) };
              if (failed?.error && typeof failed.error === "object")
                record.error = {
                  code: String(failed.error.code ?? "provider_error"),
                  message: String(failed.error.message ?? "Provider error"),
                };
            }
          } finally {
            if (activeController === controller) activeController = undefined;
          }
          if (!stopped) {
            record.endedAt = new Date().toISOString();
            await save();
          }
        }
      }
      if (!stopped) {
        result.status = result.stopReason ? "limited" : "completed";
        result.endedAt = new Date().toISOString();
        result.report = buildReport(result);
        await save();
        settle();
      }
    } catch (error) {
      if (!stopped) {
        result.status = "failed";
        result.error = String(error?.message ?? error);
        result.endedAt = new Date().toISOString();
        try {
          await save();
        } catch {}
        settle();
      }
    }
  })();
  return { stop, done };
}
