import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { buildClient } from "../build-client.mjs";

const outputPath = new URL("../lib/client.js", import.meta.url);
const packageRoot = fileURLToPath(new URL("..", import.meta.url));

test("build:check validates the generated client without writing it", async () => {
  const before = await stat(outputPath, { bigint: true });
  const contents = await readFile(outputPath);
  const result = spawnSync(process.execPath, ["build-client.mjs", "--check"], {
    cwd: packageRoot,
    encoding: "utf8",
  });
  const after = await stat(outputPath, { bigint: true });

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /lib\/client\.js matches client-src/i);
  assert.deepEqual(after.mtimeNs, before.mtimeNs);
  assert.deepEqual(await readFile(outputPath), contents);
});

test("client build is reproducible and registers the existing ModuleLoader contract", async () => {
  const generated = await buildClient({ writeOutput: false });
  const installed = await readFile(outputPath, "utf8");
  assert.equal(generated, installed);
  assert.doesNotMatch(generated, /react\/cjs|react.production/);

  let descriptor;
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(value) {
          descriptor = value;
        },
      },
    },
  };
  vm.runInNewContext(generated, sandbox);
  assert.equal(descriptor.id, "local-skill-bench");

  const React = {
    createElement(type, props, ...children) {
      return { type, props, children };
    },
  };
  let reactLoads = 0;
  const plugin = descriptor.factory((name) => {
    assert.equal(name, "react");
    reactLoads += 1;
    return React;
  });
  assert.equal(reactLoads, 1);
  assert.deepEqual(Array.from(plugin.inject), ["slots", "locale"]);

  const locales = new Map();
  const slots = [];
  const cleanup = [];
  plugin.apply({
    effect(register) {
      cleanup.push(register());
    },
    locale: {
      register(namespace, translations) {
        locales.set(namespace, translations);
        return () => locales.delete(namespace);
      },
      bind(namespace) {
        return (key) => locales.get(namespace).zh[key];
      },
    },
    slots: {
      inject(name, register) {
        register();
      },
      register(options, component) {
        slots.push({ options, component });
        return () => {};
      },
    },
  });

  assert.equal(Object.keys(locales.get("localSkillBench").zh).length, 95);
  assert.deepEqual(
    slots.map((slot) => slot.options.name),
    ["main", "sidebar.panellist"],
  );
  assert.equal(slots[0].options.key, "skill-bench");
  assert.equal(
    slots[0]
      .component({ view: "summary", t: (key) => key })
      .type({ t: (key) => key }).children[0],
    "title",
  );
  cleanup.forEach((dispose) => dispose?.());
});
