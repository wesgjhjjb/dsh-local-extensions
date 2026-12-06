import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../client-src/app.js";

const tick = () => new Promise((resolve) => setImmediate(resolve));

test("unmount aborts the current status poll, including a scheduled refresh", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const effects = [];
  const timers = [];
  const signals = [];

  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  });

  globalThis.setTimeout = (callback, delay) => {
    timers.push({ callback, delay });
    return timers.length;
  };
  globalThis.clearTimeout = () => {};
  globalThis.fetch = async (_url, options = {}) => {
    signals.push(options.signal);
    if (signals.length === 1) {
      return {
        ok: true,
        status: 200,
        async json() {
          return { ok: true, value: { state: { running: true } } };
        },
      };
    }
    return new Promise(() => {});
  };

  const React = {
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children };
    },
    useState(value) {
      return [value, () => {}];
    },
    useRef(value) {
      return { current: value };
    },
    useCallback(callback) {
      return callback;
    },
    useEffect(callback) {
      effects.push(callback);
    },
  };
  const App = createApp(React, "");
  App({ t: (key) => key });
  const cleanup = effects.map((effect) => effect()).filter(Boolean);
  await tick();
  assert.equal(timers.length, 1);

  timers[0].callback();
  assert.equal(signals.length, 2);
  assert.ok(signals[1], "each scheduled refresh must have an abort signal");
  cleanup.forEach((dispose) => dispose());
  assert.equal(signals[1].aborted, true);
});

test("pending initial load can be retried if the request hangs", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  let requests = 0;
  let firstSignal;
  globalThis.fetch = async (_url, options = {}) => {
    requests += 1;
    assert.ok(options.signal);
    if (requests === 1) {
      firstSignal = options.signal;
      return new Promise((resolve, reject) => {
        options.signal.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      });
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          value: { state: { running: false, notice: "ready" } },
        };
      },
    };
  };
  const stateValues = [];
  const refs = [];
  const effects = [];
  let stateIndex = 0;
  let refIndex = 0;
  let collectEffects = true;
  const React = {
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children };
    },
    useState(initial) {
      const index = stateIndex++;
      if (!(index in stateValues)) stateValues[index] = initial;
      const setValue = (value) => {
        stateValues[index] =
          typeof value === "function" ? value(stateValues[index]) : value;
      };
      return [stateValues[index], setValue];
    },
    useRef(initial) {
      const index = refIndex++;
      if (!(index in refs)) refs[index] = { current: initial };
      return refs[index];
    },
    useCallback(callback) {
      return callback;
    },
    useEffect(callback) {
      if (collectEffects) effects.push(callback);
    },
  };
  const App = createApp(React, "");
  const render = () => {
    stateIndex = 0;
    refIndex = 0;
    return App({
      t: (key) => ({ refresh: "刷新", loading: "读取中…" })[key] ?? key,
    });
  };

  const firstTree = render();
  const cleanup = effects.map((effect) => effect()).filter(Boolean);
  collectEffects = false;
  await tick();
  const retry = findButton(firstTree, "刷新");
  assert.ok(retry, "the pending initial load must expose a refresh action");
  retry.props.onClick();
  await tick();
  assert.equal(requests, 2);
  assert.equal(firstSignal.aborted, true);
  assert.ok(
    findNotice(render(), "ready"),
    "retry must replace loading with loaded state",
  );
  cleanup.forEach((dispose) => dispose());
});

function findNotice(node, text) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findNotice(child, text);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  if (node.props?.className === "sb-notice" && node.children.includes(text))
    return node;
  for (const child of node.children ?? []) {
    const found = findNotice(child, text);
    if (found) return found;
  }
  return null;
}

function findButton(node, label) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findButton(child, label);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  if (node.type === "button" && node.children.includes(label)) return node;
  for (const child of node.children ?? []) {
    const found = findButton(child, label);
    if (found) return found;
  }
  return null;
}

test("cancelled older action does not clear busy state of the newer action", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  const stateValues = [];
  const refs = [];
  const effects = [];
  const pendingActions = [];
  let stateIndex = 0;
  let refIndex = 0;
  let collectEffects = true;
  globalThis.fetch = async (_url, options = {}) => {
    const request = JSON.parse(options.body);
    if (request.op === "state") {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            ok: true,
            value: {
              state: {
                running: false,
                notice: "ready",
                discovered: [],
                skills: [],
              },
            },
          };
        },
      };
    }
    return new Promise((resolve, reject) => {
      const pending = { resolve, reject, signal: options.signal };
      pendingActions.push(pending);
      options.signal.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      );
    });
  };
  const React = {
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children };
    },
    useState(initial) {
      const index = stateIndex++;
      if (!(index in stateValues)) stateValues[index] = initial;
      return [
        stateValues[index],
        (value) => {
          stateValues[index] = value;
        },
      ];
    },
    useRef(initial) {
      const index = refIndex++;
      if (!(index in refs)) refs[index] = { current: initial };
      return refs[index];
    },
    useCallback(callback) {
      return callback;
    },
    useEffect(callback) {
      if (collectEffects) effects.push(callback);
    },
  };
  const App = createApp(React, "");
  const render = () => {
    stateIndex = 0;
    refIndex = 0;
    return App({
      t: (key) =>
        ({ refresh: "刷新", loading: "读取中…", objects: "对象" })[key] ?? key,
    });
  };
  render();
  const cleanup = effects.map((effect) => effect()).filter(Boolean);
  collectEffects = false;
  await tick();
  const tree = render();
  const refresh = findButton(tree, "刷新");
  assert.ok(refresh);
  const firstAction = refresh.props.onClick();
  const secondAction = refresh.props.onClick();
  await tick();
  assert.equal(pendingActions.length, 2);
  assert.equal(pendingActions[0].signal.aborted, true);
  assert.equal(
    stateValues[4],
    true,
    "the second request must retain the busy state after the first is cancelled",
  );
  pendingActions[1].resolve({
    ok: true,
    status: 200,
    async json() {
      return {
        ok: true,
        value: {
          state: {
            running: false,
            notice: "updated",
            discovered: [],
            skills: [],
          },
        },
      };
    },
  });
  await Promise.all([firstAction, secondAction]);
  assert.equal(stateValues[4], false);
  cleanup.forEach((dispose) => dispose());
});
