window.__ModuleLoader__.load({
  id: "@local/dsh-local-model-timeouts",
  factory(require) {
    const module = { exports: {} };
    const exports = module.exports;
    (function (require, module, exports) {
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// client-source.js
var client_source_exports = {};
__export(client_source_exports, {
  default: () => client_source_default
});
module.exports = __toCommonJS(client_source_exports);
var import_react = __toESM(require("react"), 1);

// timeout-config.js
var TIMEOUT_FIELD = "streamIdleTimeoutMs";
var MAX_TIMEOUT_MS = 2147483647;
function valueAtPath(root, path) {
  let value = root;
  for (const key of path) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) return void 0;
    value = value[key];
  }
  return value;
}
function readTimeoutConfig(namespace, routeKey, routePath) {
  if (!Array.isArray(routePath) || routePath.length < 2 || routePath[0] !== "providers" || routePath.at(-1) !== routeKey) {
    throw new Error("Invalid provider route path");
  }
  const fieldPath = [...routePath, TIMEOUT_FIELD];
  const valueMs = valueAtPath(namespace?.value, fieldPath);
  const userMs = valueAtPath(namespace?.user, fieldPath);
  const baseMs = valueAtPath(namespace?.base, fieldPath);
  return {
    valueMs: typeof valueMs === "number" && Number.isFinite(valueMs) && valueMs > 0 ? valueMs : void 0,
    userOverride: typeof userMs === "number" && Number.isFinite(userMs) && userMs > 0,
    baseMs: typeof baseMs === "number" && Number.isFinite(baseMs) && baseMs > 0 ? baseMs : void 0
  };
}
function buildTimeoutMutation(snapshot, ownerNamespace, routeKey, routePath, rawValue) {
  if (ownerNamespace !== "llm-pi-ai") throw new Error("Unsupported settings namespace");
  if (!snapshot || snapshot.status !== "ready" || snapshot.writable !== true) {
    throw new Error("Settings are unavailable or read-only");
  }
  if (snapshot.revision === void 0 || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0) {
    throw new Error("Settings revision is unavailable");
  }
  if (typeof routeKey !== "string" || !routeKey || routeKey === "__proto__" || routeKey === "constructor" || !Array.isArray(routePath) || routePath.length < 2 || routePath[0] !== "providers" || routePath.at(-1) !== routeKey || routePath.some((key) => typeof key !== "string" || !key || key === "__proto__" || key === "constructor")) {
    throw new Error("Invalid provider route path");
  }
  const path = [...routePath, TIMEOUT_FIELD];
  if (rawValue === null) {
    return {
      expectedRevision: snapshot.revision,
      ops: [{ op: "unset", path }]
    };
  }
  const value = typeof rawValue === "string" && rawValue.trim() !== "" ? Number(rawValue) : rawValue;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > MAX_TIMEOUT_MS) {
    throw new Error(`Timeout must be a positive finite number no greater than ${MAX_TIMEOUT_MS} ms`);
  }
  return {
    expectedRevision: snapshot.revision,
    ops: [{ op: "set", path, value }]
  };
}

// client-source.js
var NS = "localModelTimeouts";
var h = import_react.default.createElement;
var en = {
  title: "Stream idle timeout",
  label: "Maximum idle time between provider stream chunks (milliseconds)",
  inherited: "Effective value",
  override: "Saved route override",
  save: "Save",
  reset: "Restore inherited value",
  saving: "Saving\u2026",
  saved: "Timeout saved.",
  cleared: "The route now inherits its provider timeout.",
  unavailable: "Provider settings are unavailable or read-only.",
  draft: "Save this provider route before configuring its timeout.",
  help: "This is a stream-idle limit, not a total request deadline. The provider, gateway, or local proxy can still end a request earlier.",
  invalid: "Enter a positive timeout no greater than 2,147,483,647 ms."
};
var zh = {
  title: "\u6A21\u578B\u6D41\u5F0F\u7A7A\u95F2\u8D85\u65F6",
  label: "\u6D41\u4E2D\u76F8\u90BB\u6570\u636E\u5757\u7684\u6700\u957F\u7A7A\u95F2\u65F6\u95F4\uFF08\u6BEB\u79D2\uFF09",
  inherited: "\u5F53\u524D\u751F\u6548\u503C",
  override: "\u5DF2\u4FDD\u5B58\u7684\u8DEF\u7531\u8986\u76D6\u503C",
  save: "\u4FDD\u5B58",
  reset: "\u6062\u590D\u7EE7\u627F\u503C",
  saving: "\u6B63\u5728\u4FDD\u5B58\u2026",
  saved: "\u8D85\u65F6\u8BBE\u7F6E\u5DF2\u4FDD\u5B58\u3002",
  cleared: "\u8BE5\u8DEF\u7531\u5DF2\u6062\u590D\u7EE7\u627F\u63D0\u4F9B\u65B9\u8BBE\u7F6E\u3002",
  unavailable: "Provider \u8BBE\u7F6E\u4E0D\u53EF\u7528\u6216\u5F53\u524D\u4E3A\u53EA\u8BFB\u3002",
  draft: "\u8BF7\u5148\u4FDD\u5B58\u8FD9\u4E2A Provider \u8DEF\u7531\uFF0C\u518D\u8BBE\u7F6E\u8D85\u65F6\u3002",
  help: "\u8FD9\u662F\u6D41\u5F0F\u7A7A\u95F2\u8D85\u65F6\uFF0C\u4E0D\u662F\u6574\u4E2A\u8BF7\u6C42\u7684\u603B\u65F6\u9650\u3002Provider\u3001\u7F51\u5173\u6216\u672C\u5730\u4EE3\u7406\u4ECD\u53EF\u80FD\u5148\u65AD\u5F00\u8BF7\u6C42\u3002",
  invalid: "\u8BF7\u8F93\u5165\u5927\u4E8E 0 \u4E14\u4E0D\u8D85\u8FC7 2,147,483,647 \u6BEB\u79D2\u7684\u8D85\u65F6\u503C\u3002"
};
function TimeoutCard({ provider, configured, form, t }) {
  const subscribe = import_react.default.useMemo(() => (listener) => form.subscribe(listener), [form]);
  const getSnapshot = import_react.default.useMemo(() => () => form.getSnapshot(), [form]);
  const snapshot = import_react.default.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const routePath = provider.settingsPath;
  const settings = snapshot.status === "ready" ? readTimeoutConfig(snapshot, provider.provider, routePath) : { valueMs: void 0, userOverride: false, baseMs: void 0 };
  const [draft, setDraft] = import_react.default.useState(settings.userOverride ? String(settings.valueMs) : "");
  const [dirty, setDirty] = import_react.default.useState(false);
  const [busy, setBusy] = import_react.default.useState(false);
  const [message, setMessage] = import_react.default.useState("");
  const [error, setError] = import_react.default.useState("");
  const ready = configured && snapshot.status === "ready" && snapshot.writable === true && provider.settingsNs === "llm-pi-ai";
  import_react.default.useEffect(() => {
    setDirty(false);
    setDraft(settings.userOverride ? String(settings.valueMs) : "");
    setMessage("");
    setError("");
  }, [provider.provider]);
  import_react.default.useEffect(() => {
    if (!dirty) setDraft(settings.userOverride ? String(settings.valueMs) : "");
  }, [dirty, settings.userOverride, settings.valueMs]);
  const save = async () => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const change = buildTimeoutMutation(snapshot, provider.settingsNs, provider.provider, routePath, draft);
      if (!await form.mutate(change.ops, change.expectedRevision)) throw new Error(t("unavailable"));
      setDirty(false);
      setMessage(t("saved"));
    } catch (reason) {
      setError(reason && typeof reason.message === "string" ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const change = buildTimeoutMutation(snapshot, provider.settingsNs, provider.provider, routePath, null);
      if (!await form.mutate(change.ops, change.expectedRevision)) throw new Error(t("unavailable"));
      setDraft("");
      setDirty(false);
      setMessage(t("cleared"));
    } catch (reason) {
      setError(reason && typeof reason.message === "string" ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  const sectionStyle = { display: "grid", gap: 8, marginTop: 12, padding: 12, border: "1px solid var(--dsw-alias-border-l2)", borderRadius: 10 };
  const inputStyle = { minHeight: 36, width: "100%", maxWidth: 240, padding: "0 10px", borderRadius: 8, color: "var(--dsw-alias-label-primary)", background: "var(--dsw-alias-bg-base)", border: "1px solid var(--dsw-alias-border-l2)" };
  const buttonStyle = { minHeight: 34, padding: "0 12px", borderRadius: 8, cursor: "pointer" };
  return h(
    "section",
    { "aria-label": t("title"), style: sectionStyle },
    h("strong", null, t("title")),
    !ready ? h("p", { role: "status", style: { margin: 0 } }, configured ? t("unavailable") : t("draft")) : h(
      import_react.default.Fragment,
      null,
      h(
        "label",
        { style: { display: "grid", gap: 5, maxWidth: 400 } },
        h("span", null, t("label")),
        h("input", {
          type: "number",
          min: 0,
          max: MAX_TIMEOUT_MS,
          step: "any",
          inputMode: "numeric",
          value: draft,
          placeholder: String(settings.valueMs ?? settings.baseMs ?? 3e5),
          disabled: busy,
          onChange: (event) => {
            setDraft(event.currentTarget.value);
            setDirty(true);
            setMessage("");
            setError("");
          },
          style: inputStyle
        })
      ),
      h("p", { style: { margin: 0, color: "var(--dsw-alias-label-secondary)" } }, t("help")),
      h("p", { style: { margin: 0 } }, t("inherited") + ": " + (settings.baseMs ?? 3e5) + " ms" + (settings.userOverride ? " \xB7 " + t("override") + ": " + settings.valueMs + " ms" : "")),
      h(
        "div",
        { style: { display: "flex", flexWrap: "wrap", gap: 8 } },
        h("button", { type: "button", disabled: busy, onClick: save, style: buttonStyle }, busy ? t("saving") : t("save")),
        h("button", { type: "button", disabled: busy || !settings.userOverride, onClick: reset, style: buttonStyle }, t("reset"))
      ),
      message ? h("p", { role: "status", "aria-live": "polite", style: { margin: 0 } }, message) : null,
      error ? h("p", { role: "alert", "aria-live": "assertive", style: { margin: 0, color: "var(--dsw-alias-state-error-primary)" } }, error) : null,
      h("p", { style: { margin: 0, color: "var(--dsw-alias-label-secondary)" } }, t("invalid"))
    )
  );
}
var client_source_default = {
  inject: ["slots", "locale", "configForms"],
  apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { en, zh }), "local-model-timeouts: dictionaries");
    const t = ctx.locale.bind(NS);
    const form = ctx.configForms.get("llm-pi-ai");
    ctx.slots.inject("settings.models.provider-card", () => ctx.slots.register(
      { name: "settings.models.provider-card", key: "llm-pi-ai" },
      (owner) => h(TimeoutCard, { ...owner, form, t, key: owner.provider.provider })
    ));
  }
};

    })(require, module, exports);
    return module.exports.default ?? module.exports;
  },
});
