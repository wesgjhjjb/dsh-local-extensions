import test from "node:test";
import assert from "node:assert/strict";
import { createViews } from "../client-src/views.js";

function createReact() {
  return {
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children };
    },
  };
}

function findElement(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  for (const child of node.children ?? []) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

const translations = {
  import: "导入路径",
  freeze: "冻结计划",
  start: "开始对照",
  objects: "对象",
  model: "模型与预算",
  status: "状态",
  loading: "读取中…",
  "st.completed": "已结束",
};
const t = (key) => translations[key] ?? key;

test("object view renders local import controls and dispatches the selected path", () => {
  const React = createReact();
  const { ObjectsView } = createViews(React, JSON.stringify);
  const actions = [];
  const view = ObjectsView({
    t,
    state: { discovered: [], skills: [] },
    path: "/tmp/sample/SKILL.md",
    setPath() {},
    busy: false,
    act: (...args) => actions.push(args),
  });
  const importButton = findElement(
    view,
    (element) =>
      element.type === "button" && element.children.includes("导入路径"),
  );
  assert.ok(importButton);
  importButton.props.onClick();
  assert.deepEqual(actions, [
    ["import-skill", { importPath: "/tmp/sample/SKILL.md" }],
  ]);
});

test("plan view renders budget controls and freezes the current inputs", () => {
  const React = createReact();
  const { PlanView } = createViews(React, JSON.stringify);
  const actions = [];
  const form = {
    maxCalls: 10,
    maxOutputTokens: 1200,
    perCallSeconds: 30,
    totalSeconds: 300,
    casePath: "/tmp/cases.json",
  };
  const view = PlanView({
    t,
    state: { providers: [], models: [], running: false, plan: null, run: null },
    provider: "local",
    setProvider() {},
    model: "model-a",
    setModel() {},
    form,
    setForm() {},
    busy: false,
    act: (...args) => actions.push(args),
  });
  const freezeButton = findElement(
    view,
    (element) =>
      element.type === "button" && element.children.includes("冻结计划"),
  );
  assert.ok(freezeButton);
  freezeButton.props.onClick();
  assert.deepEqual(actions, [
    [
      "freeze-plan",
      {
        maxCalls: 10,
        maxOutputTokens: 1200,
        perCallSeconds: 30,
        totalSeconds: 300,
        casePath: "/tmp/cases.json",
        provider: "local",
        model: "model-a",
      },
    ],
  ]);
});

test("reports view opens the selected execution record", () => {
  const React = createReact();
  const { ReportsView } = createViews(React, JSON.stringify);
  const updates = [];
  const view = ReportsView({
    t,
    state: {
      report: {
        recommendation: "insufficient_evidence",
        control: { specPasses: 0, evaluable: 1, standardsPasses: 0 },
        candidate: { specPasses: 0, evaluable: 1, standardsPasses: 0 },
        coverage: { evaluable: 2, expectedCalls: 2 },
        paired: { wins: 0, ties: 1, losses: 0 },
        reasons: [],
        scope: { synthetic: true },
      },
      run: {
        records: [
          {
            id: "record-1",
            caseId: "case-1",
            group: "control",
            status: "success",
            spec: true,
            standards: true,
            expected: { answer: 42 },
            rawOutput: '{"answer":42}',
          },
        ],
      },
      runs: [],
      stale: false,
    },
    busy: false,
    detail: null,
    setDetail: (value) => updates.push(value),
    act() {},
  });
  const openButton = findElement(
    view,
    (element) => element.type === "button" && element.children.includes("open"),
  );
  assert.ok(openButton);
  openButton.props.onClick();
  assert.deepEqual(updates, ["record-1"]);
});
