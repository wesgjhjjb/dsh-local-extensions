import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { apply } from "../lib/index.js";

// Stub host: records the exact Fetch route the plugin registers and drives it
// through real Request objects, so the test exercises the same bytes the
// desktop panel sends.
function stubContext() {
  const routes = [];
  const effects = [];
  const llm = {
    listProviders: () => [{ id: "fixture", name: "Fixture" }],
    listModels: async () => [{ id: "fixture-model", name: "Fixture Model" }],
    resolveCallConfig: (config) => ({ ...config, temperature: 0 }),
  };
  const ctx = {
    llm,
    effect: (fn) => {
      effects.push(fn);
      return () => {};
    },
    inject: (deps, cb) => {
      if (deps.includes("connection")) {
        const connection = {
          fetch: {
            register: (route) => {
              routes.push(route);
              return () => {};
            },
          },
        };
        cb({ connection });
      }
      return () => {};
    },
  };
  return { ctx, routes, effects };
}

const post = (body) =>
  new Request("http://127.0.0.1/api/skill-bench", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

async function fixture(t) {
  const home = await mkdtemp(path.join(os.tmpdir(), "bench-route-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const skill = path.join(home, "skills", "sample");
  await mkdir(skill, { recursive: true });
  await writeFile(
    path.join(skill, "SKILL.md"),
    "---\nname: example\ndescription: Structured JSON extraction.\n---\nOnly return JSON.",
  );
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(() => {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  });
  const { ctx, routes, effects } = stubContext();
  apply(ctx);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].path, "/api/skill-bench");
  assert.deepEqual(routes[0].methods, ["POST"]);
  assert.equal(routes[0].requestBody, "buffered");
  t.after(() => {
    for (const fn of effects) {
      try {
        fn();
      } catch {}
    }
  });
  const call = async (body) => {
    const response = await routes[0].fetch(post(body));
    return { status: response.status, body: await response.json() };
  };
  return { call, skill };
}

test("desktop route reports state and rejects malformed operations", async (t) => {
  const { call } = await fixture(t);
  const state = await call({ op: "state", sessionId: "desktop-test" });
  assert.equal(state.status, 200);
  assert.equal(state.body.ok, true);
  assert.equal(state.body.value.state.selected, null);
  assert.equal(state.body.value.state.running, false);
  assert.equal(state.body.value.state.demoCasePath, "examples/cases.json");
  assert.ok(Array.isArray(state.body.value.state.runs));

  const unknownOp = await call({ op: "nope" });
  assert.equal(unknownOp.status, 400);
  assert.equal(unknownOp.body.ok, false);
  assert.match(unknownOp.body.error.message, /未知请求/);

  const unknownAction = await call({ op: "act", action: "drop-tables" });
  assert.equal(unknownAction.status, 400);
  assert.match(unknownAction.body.error.message, /未知操作/);

  const oversized = await call({
    op: "act",
    action: "refresh",
    padding: "x".repeat(17000),
  });
  assert.equal(oversized.status, 400);
  assert.match(oversized.body.error.message, /16 KiB/);

  const notObject = await call([1, 2, 3]);
  assert.equal(notObject.status, 400);
  assert.match(notObject.body.error.message, /必须为对象/);

  const notJson = await call("{oops");
  assert.equal(notJson.status, 400);
  assert.match(notJson.body.error.message, /有效 JSON/);
});

test("desktop route drives the same workbench as the native panel", async (t) => {
  const { call, skill } = await fixture(t);
  const imported = await call({
    op: "act",
    sessionId: "desktop-test",
    action: "import-skill",
    args: { importPath: skill },
  });
  assert.equal(imported.status, 200);
  assert.equal(imported.body.value.state.selected.name, "example");
  assert.equal(imported.body.value.state.selected.supported, true);
  assert.match(imported.body.value.state.notice, /已保存内容副本/);

  const model = await call({
    op: "act",
    sessionId: "desktop-test",
    action: "set-model",
    args: { provider: "fixture", model: "fixture-model" },
  });
  assert.equal(model.body.value.state.settings.provider, "fixture");
  assert.match(model.body.value.state.notice, /fixture-model/);

  // Field-level validation is a toast on the panel, not a transport failure:
  // the run state stays untouched and the user keeps their inputs.
  const emptyModel = await call({
    op: "act",
    sessionId: "desktop-test",
    action: "set-model",
    args: { provider: "fixture", model: "" },
  });
  assert.equal(emptyModel.status, 200);
  assert.match(emptyModel.body.value.effect.toast, /模型ID/);
  assert.equal(emptyModel.body.value.state.settings.model, "fixture-model");

  const frozen = await call({
    op: "act",
    sessionId: "desktop-test",
    action: "freeze-plan",
    args: {
      provider: "fixture",
      model: "fixture-model",
      maxCalls: 10,
      maxOutputTokens: 400,
      perCallSeconds: 5,
      totalSeconds: 30,
    },
  });
  assert.equal(frozen.status, 200);
  const plan = frozen.body.value.state.plan;
  assert.equal(plan.cases.length, 5);
  assert.equal(plan.demo, true);
  assert.equal(plan.environment.provider, "fixture");
  assert.equal(plan.budget.maxCalls, 10);
  assert.equal(typeof plan.fingerprint, "string");
  assert.equal(frozen.body.value.state.stale, false);

  const unknownSkill = await call({
    op: "act",
    sessionId: "desktop-test",
    action: "select-skill",
    args: { fingerprint: "nope" },
  });
  assert.equal(unknownSkill.status, 200);
  assert.equal(
    unknownSkill.body.value.state.selected.fingerprint,
    plan.skillFingerprint,
  );
});
