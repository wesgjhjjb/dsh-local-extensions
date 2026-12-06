import test from "node:test";
import assert from "node:assert/strict";
import { buildView } from "../lib/views.js";

test("readable fallback keeps navigation and explains form limitation", () => {
  const view = buildView({ page: "objects", supportsForms: false });
  assert.equal(view.type, "stack");
  assert.match(JSON.stringify(view), /输入框|路径/);
  assert.ok(!JSON.stringify(view).includes("textField"));
});

test("native panel leaves accent and semantic colors to the app theme", () => {
  const view = buildView({ page: "objects", supportsForms: true });
  assert.equal(view.accent, "app");
  assert.equal(Object.hasOwn(view.children[0], "style"), false);
});
