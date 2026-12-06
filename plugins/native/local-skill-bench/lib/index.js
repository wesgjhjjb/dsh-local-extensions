import os from "node:os";
import path from "node:path";
import { readFileSync } from "node:fs";
import { BenchStore } from "./store.js";
import { Workbench } from "./workbench.js";
import { buildView } from "./views.js";
import {
  createHostExecutor,
  snapshotEnvironment,
  publicError,
} from "./host-adapter.js";
import { readOperation } from "./http.js";

export const name = "local-skill-bench";

const ACTIONS = [
  "objects-page",
  "plan-page",
  "reports-page",
  "refresh",
  "import-skill",
  "import-example",
  "import-local",
  "discover",
  "select-skill",
  "default-model",
  "models",
  "select-model",
  "set-model",
  "freeze-plan",
  "start",
  "stop",
  "open-run",
  "record",
  "copy-report",
  "export-report",
  "skills-prev",
  "skills-next",
  "models-prev",
  "models-next",
  "runs-prev",
  "runs-next",
];
const ROUTE = "/api/skill-bench";
const safeService = (ctx, key) => {
  try {
    return ctx.get?.(key) ?? ctx[key];
  } catch {
    return undefined;
  }
};

export function apply(ctx) {
  const home = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  let hostVersion = "unknown";
  try {
    hostVersion =
      JSON.parse(readFileSync("/etc/dsh-app/runtime.json", "utf8")).version ??
      "unknown";
  } catch {}
  const modelContext = {
    get llm() {
      return safeService(ctx, "llm");
    },
  };
  const providers = () => {
    try {
      return (modelContext.llm?.listProviders?.() ?? [])
        .map((p) => (typeof p === "string" ? { id: p, name: p } : p))
        .filter((p) => p && typeof p.id === "string");
    } catch {
      return [];
    }
  };
  const workbench = new Workbench({
    store: new BenchStore(path.join(home, "dsh-go/data/local-skill-bench")),
    executor: createHostExecutor(modelContext),
    snapshotEnvironment: (selection, maxTokens) =>
      snapshotEnvironment(modelContext, selection, maxTokens, hostVersion),
    listProviders: providers,
    listModels: async (provider) =>
      modelContext.llm?.listModels ? modelContext.llm.listModels(provider) : [],
    defaultModel: () => {
      try {
        return (
          safeService(ctx, "agentDefaultModel")?.currentSelection?.() ?? null
        );
      } catch {
        return null;
      }
    },
    home,
    hostVersion,
    exportDir: process.env.SKILL_BENCH_EXPORT_DIR || "/sdcard/Download/DSH-Go",
  });
  const disposers = [];
  const track = (release) => {
    if (typeof release === "function") disposers.push(release);
  };
  const dispose = () => {
    try {
      workbench.dispose();
    } catch {}
    for (const release of disposers.reverse()) {
      try {
        release?.();
      } catch {}
    }
  };
  if (ctx.effect) ctx.effect(() => dispose);

  // Native face: the dsh-go phone app panel. Absent on desktop engines, so the
  // inject simply never runs there.
  track(
    ctx.inject(["dshGo"], (ctx) => {
      const owned = [];
      owned.push(
        ctx.dshGo.panel("bench", {
          view: (scope, caps) =>
            buildView({
              page: workbench.session(scope).page,
              supportsForms:
                Array.isArray(caps?.components) &&
                caps.components.includes("form") &&
                caps.components.includes("textField"),
            }),
          data: (scope, emit) => workbench.subscribe(scope, emit),
          actions: Object.fromEntries(
            ACTIONS.map((id) => [
              id,
              (scope, event) => workbench.handle(id, scope, event),
            ]),
          ),
        }),
      );
      owned.push(
        ctx.dshGo.on("bench-import-draft", async (scope, event) => {
          const effect = await workbench.handle("import-draft", scope, event);
          return { ...effect, open: "panel:bench" };
        }),
      );
      return () => {
        for (const release of owned.reverse()) {
          try {
            release?.();
          } catch {}
        }
      };
    }),
  );

  // Desktop face: the Web UI panel talks to the same workbench over one
  // bounded JSON route.
  track(
    ctx.inject(["connection"], (ctx) => {
      const owned = [];
      owned.push(
        ctx.connection.fetch.register({
          path: ROUTE,
          methods: ["POST"],
          requestBody: "buffered",
          async fetch(request) {
            try {
              const args = await readOperation(request);
              const scope = {
                sessionId:
                  typeof args.sessionId === "string" && args.sessionId
                    ? args.sessionId.slice(0, 64)
                    : "desktop",
              };
              if (args.op === "state")
                return reply({ state: workbench.desktopState(scope) });
              if (args.op === "act") {
                const action = String(args.action ?? "");
                if (!ACTIONS.includes(action))
                  throw Object.assign(new Error("未知操作"), { expose: true });
                const effect = await workbench.handle(action, scope, {
                  value:
                    args.args && typeof args.args === "object" ? args.args : {},
                });
                return reply({ effect, state: workbench.desktopState(scope) });
              }
              throw Object.assign(new Error("未知请求"), { expose: true });
            } catch (error) {
              return Response.json(
                {
                  ok: false,
                  error: {
                    code: "skill-bench/operation-failed",
                    message: exposedMessage(error),
                  },
                },
                { status: 400, headers: { "cache-control": "no-store" } },
              );
            }
          },
        }),
      );
      return () => {
        for (const release of owned.reverse()) {
          try {
            release?.();
          } catch {}
        }
      };
    }),
  );

  return dispose;
}

function reply(value) {
  return Response.json(
    { ok: true, value },
    { headers: { "cache-control": "no-store" } },
  );
}

// Validation errors carry `expose` and are safe to show verbatim; anything else
// goes through the redacting mapper so gateway text never reaches the browser.
function exposedMessage(error) {
  return error?.expose && typeof error.message === "string"
    ? error.message
    : publicError(error);
}
