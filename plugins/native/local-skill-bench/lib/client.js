window.__ModuleLoader__.load({
  id: 'local-skill-bench',
  factory(require) {
    const module = { exports: {} }
    const exports = module.exports
    var __defProp = Object.defineProperty;
    var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
    var __getOwnPropNames = Object.getOwnPropertyNames;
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
    var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

    // client-src/entry.js
    var entry_exports = {};
    __export(entry_exports, {
      createPlugin: () => createPlugin
    });
    module.exports = __toCommonJS(entry_exports);

    // client-src/locales.js
    var zh = {
      title: "Skill \u9A8C\u8D27\u53F0",
      intro: "\u5BFC\u5165\u6280\u80FD \xB7 \u51BB\u7ED3\u4EFB\u52A1\u4E0E\u9884\u7B97 \xB7 \u6709/\u65E0\u6280\u80FD\u5BF9\u7167 \xB7 \u9010\u9898\u8BC1\u636E",
      objects: "\u5BF9\u8C61",
      plan: "\u8BA1\u5212\u4E0E\u8FD0\u884C",
      reports: "\u62A5\u544A",
      importPath: "Skill \u8DEF\u5F84\uFF08\u76EE\u5F55\u6216 SKILL.md\uFF09",
      import: "\u5BFC\u5165\u8DEF\u5F84",
      importDemo: "\u5BFC\u5165\u5185\u7F6E\u793A\u4F8B",
      discover: "\u68C0\u7D22\u672C\u673A Skill",
      discovered: "\u672C\u673A Skill \u76EE\u5F55",
      pick: "\u5BFC\u5165",
      selected: "\u5F53\u524D\u5F85\u9A8C\u5BF9\u8C61",
      none: "\u5C1A\u672A\u5BFC\u5165\u6280\u80FD",
      fingerprint: "\u5185\u5BB9\u6307\u7EB9",
      supported: "\u53EF\u505A\u6B63\u6587\u5BF9\u7167",
      unsupported: "\u5B58\u5728\u672A\u6EE1\u8DB3\u6761\u4EF6",
      findings: "\u4F53\u68C0\u53D1\u73B0",
      source: "\u6765\u6E90\u8DEF\u5F84",
      model: "\u6A21\u578B\u4E0E\u9884\u7B97",
      provider: "\u63D0\u4F9B\u65B9",
      modelId: "\u6A21\u578B ID",
      useDefault: "\u7528\u5BBF\u4E3B\u9ED8\u8BA4\u6A21\u578B",
      saveModel: "\u4FDD\u5B58\u9009\u62E9",
      loadModels: "\u8F7D\u5165\u6A21\u578B\u5217\u8868",
      maxCalls: "\u6700\u591A\u8C03\u7528\u6B21\u6570",
      maxTokens: "\u5355\u6B21\u8F93\u51FA\u4E0A\u9650\uFF08token\uFF09",
      perCall: "\u5355\u6B21\u8D85\u65F6\uFF08\u79D2\uFF09",
      total: "\u603B\u8D85\u65F6\uFF08\u79D2\uFF09",
      casePath: "\u81EA\u5B9A\u4E49\u7528\u4F8B JSON \u8DEF\u5F84\uFF08\u7559\u7A7A\u7528 5 \u9053\u6F14\u793A\u9898\uFF09",
      freeze: "\u51BB\u7ED3\u8BA1\u5212",
      frozen: "\u5DF2\u51BB\u7ED3\u8BA1\u5212",
      notFrozen: "\u5C1A\u672A\u51BB\u7ED3\u8BA1\u5212",
      start: "\u5F00\u59CB\u5BF9\u7167",
      stop: "\u505C\u6B62",
      running: "\u8FD0\u884C\u4E2D",
      status: "\u72B6\u6001",
      progress: "\u8FDB\u5EA6",
      recommend: "\u7ED3\u8BBA",
      spec: "\u89C4\u683C\uFF08\u662F\u5426\u7B26\u5408\u9884\u671F\u7B54\u6848\uFF09",
      standards: "\u6807\u51C6\uFF08\u662F\u5426\u53EA\u8F93\u51FA\u5E72\u51C0 JSON\uFF09",
      control: "\u65E0\u6280\u80FD",
      candidate: "\u6709\u6280\u80FD",
      attempts: "\u5C1D\u8BD5",
      evaluable: "\u6709\u6548",
      passes: "\u901A\u8FC7",
      paired: "\u9010\u9898\u5BF9\u7167",
      wins: "\u80DC",
      ties: "\u5E73",
      losses: "\u8D1F",
      coverage: "\u8986\u76D6",
      expectedCalls: "\u5E94\u8DD1\u8C03\u7528",
      attempted: "\u5DF2\u5C1D\u8BD5",
      missing: "\u7F3A\u5931",
      costs: "\u6210\u672C",
      records: "\u9010\u9898\u8BC1\u636E",
      record: "\u8BB0\u5F55",
      group: "\u5206\u7EC4",
      finish: "\u7ED3\u675F\u539F\u56E0",
      error: "\u9519\u8BEF",
      raw: "\u539F\u59CB\u8F93\u51FA",
      expected: "\u9884\u671F",
      caseId: "\u9898\u76EE",
      empty: "\u8FD8\u6CA1\u6709\u8BB0\u5F55",
      history: "\u5386\u53F2\u9A8C\u8D27\u5355",
      open: "\u67E5\u770B",
      stale: "\u5F53\u524D\u9009\u62E9\u4E0E\u8FD9\u4EFD\u62A5\u544A\u51BB\u7ED3\u7684\u6761\u4EF6\u4E0D\u4E00\u81F4\uFF0C\u8BF7\u4EE5\u62A5\u544A\u4E2D\u7684\u6761\u4EF6\u4E3A\u51C6\u3002",
      demo: "\u5185\u7F6E\u6F14\u793A\u9898\uFF0C\u4E0D\u4F5C\u4E3A\u5E7F\u6CDB\u6536\u76CA\u8BC1\u636E\u3002",
      loading: "\u8BFB\u53D6\u4E2D\u2026",
      failed: "\u64CD\u4F5C\u5931\u8D25",
      refresh: "\u5237\u65B0",
      notRun: "\u5C1A\u672A\u5F00\u59CB",
      reasons: "\u539F\u56E0",
      limits: "\u53EA\u505A\u72EC\u7ACB\u6587\u672C\u5BF9\u7167\uFF1A\u6BCF\u9898\u5355\u72EC\u8BF7\u6C42\u3001\u4E0D\u5E26\u5DE5\u5177\u4E0E\u5386\u53F2\u3001\u53EA\u6CE8\u5165\u6280\u80FD\u6B63\u6587\uFF1B\u4E0D\u9A8C\u8BC1\u81EA\u7136\u89E6\u53D1\u3001\u811A\u672C\u4E0E\u5B8C\u6574 Agent \u884C\u4E3A\u3002\u8D39\u7528\u672A\u77E5\u3002",
      privacy: "\u672C\u5730\u4FDD\u5B58\u539F\u59CB\u4EFB\u52A1\u4E0E\u8F93\u51FA\uFF1B\u8FD0\u884C\u65F6\u4F1A\u53D1\u9001\u7ED9\u6240\u9009\u6A21\u578B\u3002",
      copy: "\u590D\u5236\u6458\u8981",
      export: "\u5BFC\u51FA",
      budget: "\u9884\u7B97",
      planFingerprint: "\u8BA1\u5212\u6307\u7EB9",
      skillName: "\u6280\u80FD",
      closeHint: "\u5173\u95ED\u9762\u677F\u4E0D\u4F1A\u505C\u6B62\u8FD0\u884C\uFF1B\u70B9\u300C\u505C\u6B62\u300D\u624D\u4F1A\u8BF7\u6C42\u53D6\u6D88\u3002",
      "st.running": "\u8FD0\u884C\u4E2D",
      "st.completed": "\u5DF2\u7ED3\u675F",
      "st.limited": "\u8FBE\u5230\u9650\u5236",
      "st.stopped": "\u5DF2\u505C\u6B62",
      "st.failed": "\u8FD0\u884C\u6545\u969C",
      "st.interrupted": "\u4E0A\u6B21\u4E2D\u65AD",
      "st.success": "\u901A\u8FC7",
      "st.task_failed": "\u4EFB\u52A1\u672A\u8FC7",
      "st.infra_error": "\u57FA\u7840\u8BBE\u65BD\u6545\u969C",
      "st.unverifiable": "\u65E0\u6CD5\u6838\u9A8C",
      "st.aborted": "\u5DF2\u4E2D\u6B62",
      "rc.improve": "\u9650\u5B9A\u573A\u666F\uFF1A\u672C\u6B21\u6837\u672C\u89C2\u5BDF\u5230\u6539\u5584\uFF0C\u4ECD\u9700\u771F\u5B9E\u4EFB\u52A1\u590D\u6D4B\u3002",
      "rc.no_effect": "\u4FDD\u7559\u5F53\u524D\uFF1A\u672C\u6B21\u672A\u89C2\u5BDF\u5230\u660E\u786E\u989D\u5916\u6536\u76CA\u3002",
      "rc.regression": "\u6682\u4E0D\u542F\u7528\uFF1A\u672C\u6B21\u51FA\u73B0\u9000\u6B65\uFF0C\u8BF7\u67E5\u770B\u9010\u9898\u8BC1\u636E\u3002",
      "rc.insufficient_evidence": "\u8BC1\u636E\u4E0D\u8DB3\uFF1A\u5148\u8865\u9F50\u4EFB\u52A1\u3001\u6709\u6548\u7ED3\u679C\u6216\u91CD\u590D\u8FD0\u884C\u3002"
    };
    var en = {
      title: "Skill Bench",
      intro: "Import a skill \xB7 freeze tasks and budget \xB7 with/without comparison \xB7 per-case evidence",
      objects: "Objects",
      plan: "Plan and run",
      reports: "Report",
      importPath: "Skill path (directory or SKILL.md)",
      import: "Import path",
      importDemo: "Import built-in example",
      discover: "Find local skills",
      discovered: "Local skill folders",
      pick: "Import",
      selected: "Selected skill",
      none: "No skill imported yet",
      fingerprint: "Fingerprint",
      supported: "Body comparison supported",
      unsupported: "Unmet conditions",
      findings: "Findings",
      source: "Source path",
      model: "Model and budget",
      provider: "Provider",
      modelId: "Model ID",
      useDefault: "Use host default model",
      saveModel: "Save selection",
      loadModels: "Load model list",
      maxCalls: "Max calls",
      maxTokens: "Output cap per call (tokens)",
      perCall: "Timeout per call (s)",
      total: "Total timeout (s)",
      casePath: "Custom case JSON path (empty = 5 demo cases)",
      freeze: "Freeze plan",
      frozen: "Plan frozen",
      notFrozen: "No frozen plan",
      start: "Start comparison",
      stop: "Stop",
      running: "Running",
      status: "Status",
      progress: "Progress",
      recommend: "Conclusion",
      spec: "Spec (matches expected answer)",
      standards: "Standards (clean JSON only)",
      control: "Without skill",
      candidate: "With skill",
      attempts: "Attempts",
      evaluable: "Evaluable",
      passes: "Passes",
      paired: "Paired results",
      wins: "wins",
      ties: "ties",
      losses: "losses",
      coverage: "Coverage",
      expectedCalls: "Expected calls",
      attempted: "Attempted",
      missing: "Missing",
      costs: "Cost",
      records: "Evidence",
      record: "Record",
      group: "Group",
      finish: "Finish reason",
      error: "Error",
      raw: "Raw output",
      expected: "Expected",
      caseId: "Case",
      empty: "No records yet",
      history: "Past runs",
      open: "Open",
      stale: "Current selection differs from the frozen conditions of this report.",
      demo: "Built-in demo cases cannot prove broad benefit.",
      loading: "Loading\u2026",
      failed: "Operation failed",
      refresh: "Refresh",
      notRun: "Not started",
      reasons: "Reasons",
      limits: "Independent text comparison only: one request per case, no tools or history, skill body injected. Natural triggering, scripts and full agent behavior are not tested. Billing is unknown.",
      privacy: "Raw tasks and outputs are stored locally and sent to the selected model while running.",
      copy: "Copy summary",
      export: "Export",
      budget: "Budget",
      planFingerprint: "Plan fingerprint",
      skillName: "Skill",
      closeHint: "Closing this panel does not stop the run; use Stop to request cancellation.",
      "st.running": "Running",
      "st.completed": "Completed",
      "st.limited": "Limit reached",
      "st.stopped": "Stopped",
      "st.failed": "Failed",
      "st.interrupted": "Interrupted",
      "st.success": "Pass",
      "st.task_failed": "Task failed",
      "st.infra_error": "Infrastructure error",
      "st.unverifiable": "Unverifiable",
      "st.aborted": "Aborted",
      "rc.improve": "Narrow scope: this sample improved; re-test on real tasks.",
      "rc.no_effect": "Keep current: no clear extra benefit observed.",
      "rc.regression": "Do not enable yet: a regression appeared; read the evidence.",
      "rc.insufficient_evidence": "Insufficient evidence: add tasks, valid results or repeats."
    };

    // client-src/styles.css
    var styles_default = '.sb {\n  height: 100%;\n  overflow: auto;\n  box-sizing: border-box;\n  background: var(--dsw-alias-bg-base);\n  color: var(--dsw-alias-label-primary);\n  font:\n    14px/1.6 system-ui,\n    sans-serif;\n}\n.sb-inner {\n  max-width: 1120px;\n  margin: 0 auto;\n  padding: 28px 32px 60px;\n}\n.sb h1 {\n  font-size: 24px;\n  margin: 0 0 4px;\n}\n.sb h2 {\n  font-size: 18px;\n  margin: 32px 0 10px;\n}\n.sb h3 {\n  font-size: 15px;\n  margin: 18px 0 8px;\n}\n.sb-muted {\n  color: var(--dsw-alias-label-secondary);\n  margin: 0;\n}\n.sb-nav {\n  display: flex;\n  gap: 8px;\n  margin: 20px 0 4px;\n  flex-wrap: wrap;\n}\n.sb button,\n.sb select,\n.sb input {\n  font: inherit;\n  color: inherit;\n  background: var(--dsw-alias-bg-layer-1);\n  border: 1px solid var(--dsw-alias-border-l2);\n  border-radius: 8px;\n  padding: 8px 12px;\n  box-sizing: border-box;\n}\n.sb button {\n  cursor: pointer;\n}\n.sb button:hover:not(:disabled) {\n  background: var(--dsw-alias-interactive-bg-hover);\n}\n.sb button:disabled {\n  opacity: 0.5;\n  cursor: default;\n}\n.sb button[aria-current="page"] {\n  background: var(--dsw-alias-bg-module-platform);\n  border-color: var(--dsw-alias-border-l3);\n}\n.sb button.sb-primary {\n  background: var(--dsw-alias-button-primary-fill);\n  color: var(--dsw-alias-label-primary-inverse, var(--dsw-alias-bg-base));\n}\n.sb input {\n  min-width: 220px;\n  flex: 1;\n}\n.sb-row {\n  display: flex;\n  gap: 10px;\n  align-items: center;\n  flex-wrap: wrap;\n  padding: 12px 0;\n  border-bottom: 1px solid var(--dsw-alias-border-l1);\n}\n.sb-row:last-child {\n  border-bottom: none;\n}\n.sb-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));\n  gap: 12px;\n}\n.sb-card {\n  border: 1px solid var(--dsw-alias-border-l1);\n  border-radius: 10px;\n  padding: 14px 16px;\n}\n.sb-k {\n  color: var(--dsw-alias-label-secondary);\n  font-size: 12px;\n}\n.sb-v {\n  font-size: 15px;\n  word-break: break-all;\n}\n.sb-list {\n  list-style: none;\n  margin: 0;\n  padding: 0;\n}\n.sb-list li {\n  display: flex;\n  gap: 12px;\n  align-items: center;\n  justify-content: space-between;\n  padding: 10px 0;\n  border-bottom: 1px solid var(--dsw-alias-border-l1);\n  flex-wrap: wrap;\n}\n.sb-tag {\n  font-size: 12px;\n  padding: 2px 8px;\n  border-radius: 999px;\n  border: 1px solid var(--dsw-alias-border-l2);\n  color: var(--dsw-alias-label-secondary);\n}\n.sb-bad {\n  color: var(--dsw-alias-state-error-primary);\n}\n.sb-notice {\n  border-left: 3px solid var(--dsw-alias-border-l3);\n  padding: 8px 12px;\n  margin: 16px 0;\n  background: var(--dsw-alias-bg-layer-1);\n  border-radius: 0 8px 8px 0;\n}\n.sb-pre {\n  white-space: pre-wrap;\n  word-break: break-word;\n  background: var(--dsw-alias-bg-layer-1);\n  border: 1px solid var(--dsw-alias-border-l1);\n  border-radius: 8px;\n  padding: 10px 12px;\n  max-height: 320px;\n  overflow: auto;\n  font:\n    12px/1.5 ui-monospace,\n    monospace;\n}\n.sb-table {\n  width: 100%;\n  border-collapse: collapse;\n}\n.sb-table th,\n.sb-table td {\n  text-align: left;\n  padding: 8px 10px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1);\n  font-size: 13px;\n}\n.sb-table th {\n  color: var(--dsw-alias-label-secondary);\n  font-weight: 500;\n}\n.sb :focus-visible {\n  outline: 2px solid var(--dsw-alias-label-primary);\n  outline-offset: 2px;\n}\n';

    // client-src/transport.js
    async function api(body, signal) {
      const response = await fetch("/api/skill-bench", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
        signal
      });
      let data = null;
      try {
        data = await response.json();
      } catch {
      }
      if (!data || !data.ok) {
        throw new Error(data?.error?.message || "HTTP " + response.status);
      }
      return data.value;
    }
    function sessionKey() {
      try {
        let value = localStorage.getItem("skill-bench-session");
        if (!value) {
          value = "web-" + Math.random().toString(36).slice(2, 10);
          localStorage.setItem("skill-bench-session", value);
        }
        return value;
      } catch {
        return "web";
      }
    }
    function formatValue(value) {
      return typeof value === "string" ? value : JSON.stringify(value, null, 2);
    }

    // client-src/views/objects.js
    function createObjectsView(React) {
      const h = React.createElement;
      function ObjectsView({ t, state, path, setPath, busy, act }) {
        const selected = state.selected;
        return h(
          "section",
          null,
          h("h2", null, t("objects")),
          h(
            "div",
            { className: "sb-row" },
            h("input", {
              value: path,
              placeholder: t("importPath"),
              onChange: (e) => setPath(e.target.value)
            }),
            h(
              "button",
              {
                disabled: busy,
                onClick: () => act("import-skill", { importPath: path })
              },
              t("import")
            ),
            h(
              "button",
              { disabled: busy, onClick: () => act("import-example") },
              t("importDemo")
            ),
            h(
              "button",
              { disabled: busy, onClick: () => act("discover") },
              t("discover")
            )
          ),
          state.discovered && state.discovered.length ? h(
            "div",
            null,
            h("h3", null, t("discovered")),
            h(
              "ul",
              { className: "sb-list" },
              state.discovered.slice(0, 40).map(
                (s) => h(
                  "li",
                  { key: s.name },
                  h("span", null, s.name),
                  h(
                    "button",
                    {
                      disabled: busy,
                      onClick: () => act("import-local", { name: s.name })
                    },
                    t("pick")
                  )
                )
              )
            )
          ) : null,
          selected ? h(
            "div",
            { className: "sb-card", style: { marginTop: 12 } },
            h("div", { className: "sb-k" }, t("selected")),
            h("div", { className: "sb-v" }, selected.name),
            h("p", { className: "sb-muted" }, selected.description || ""),
            h(
              "p",
              { className: "sb-muted" },
              t("fingerprint") + "\uFF1A" + String(selected.fingerprint).slice(0, 24) + " \xB7 " + (selected.supported ? t("supported") : t("unsupported"))
            ),
            h(
              "p",
              { className: "sb-muted" },
              t("source") + "\uFF1A" + (selected.sourcePath || "")
            ),
            selected.findings && selected.findings.length ? h(
              "div",
              null,
              h("h3", null, t("findings")),
              h(
                "ul",
                { className: "sb-list" },
                selected.findings.slice(0, 10).map(
                  (f, i) => h(
                    "li",
                    { key: i },
                    h("span", null, f.message),
                    h("span", { className: "sb-tag" }, f.level)
                  )
                )
              )
            ) : null
          ) : h(
            "p",
            { className: "sb-muted", style: { marginTop: 12 } },
            t("none")
          ),
          state.skills && state.skills.length ? h(
            "div",
            null,
            h("h3", null, t("objects")),
            h(
              "ul",
              { className: "sb-list" },
              state.skills.slice(0, 30).map(
                (s) => h(
                  "li",
                  { key: s.fingerprint },
                  h(
                    "span",
                    null,
                    s.name + " \xB7 " + String(s.fingerprint).slice(0, 12)
                  ),
                  h(
                    "button",
                    {
                      disabled: busy || selected && s.fingerprint === selected.fingerprint,
                      onClick: () => act("select-skill", {
                        fingerprint: s.fingerprint
                      })
                    },
                    selected && s.fingerprint === selected.fingerprint ? t("selected") : t("open")
                  )
                )
              )
            )
          ) : null
        );
      }
      return ObjectsView;
    }

    // client-src/views/shared.js
    function createMetric(React) {
      const h = React.createElement;
      return (label, value) => h(
        "div",
        { className: "sb-card", key: label },
        h("div", { className: "sb-k" }, label),
        h("div", { className: "sb-v" }, value)
      );
    }

    // client-src/views/plan.js
    function createPlanView(React) {
      const h = React.createElement;
      const metric = createMetric(React);
      function PlanView({
        t,
        state,
        provider,
        setProvider,
        model,
        setModel,
        form,
        setForm,
        busy,
        act
      }) {
        const plan = state.plan;
        const run = state.run;
        const label = (code) => t("st." + code) || code;
        return h(
          "section",
          null,
          h("h2", null, t("model")),
          h(
            "div",
            { className: "sb-row" },
            h("span", { className: "sb-k" }, t("provider")),
            h(
              "select",
              { value: provider, onChange: (e) => setProvider(e.target.value) },
              (state.providers || []).map(
                (p) => h("option", { key: p.id, value: p.id }, p.name || p.id)
              )
            ),
            h("span", { className: "sb-k" }, t("modelId")),
            h("input", {
              value: model,
              onChange: (e) => setModel(e.target.value)
            }),
            h(
              "button",
              { disabled: busy, onClick: () => act("default-model") },
              t("useDefault")
            ),
            h(
              "button",
              { disabled: busy, onClick: () => act("models") },
              t("loadModels")
            ),
            h(
              "button",
              {
                disabled: busy,
                onClick: () => act("set-model", { provider, model })
              },
              t("saveModel")
            )
          ),
          state.models && state.models.length ? h(
            "div",
            { className: "sb-row" },
            h("span", { className: "sb-k" }, t("modelId")),
            h(
              "select",
              {
                value: "",
                onChange: (e) => {
                  if (e.target.value)
                    act("select-model", {
                      provider,
                      model: e.target.value
                    });
                }
              },
              h("option", { value: "" }, "\u2014"),
              state.models.slice(0, 80).map(
                (m) => h(
                  "option",
                  { key: m.provider + "/" + m.id, value: m.id },
                  m.provider + " / " + (m.name || m.id)
                )
              )
            )
          ) : null,
          h("h2", null, t("budget")),
          h(
            "div",
            { className: "sb-grid" },
            [
              ["maxCalls", t("maxCalls")],
              ["maxOutputTokens", t("maxTokens")],
              ["perCallSeconds", t("perCall")],
              ["totalSeconds", t("total")]
            ].map(
              (pair) => h(
                "label",
                { key: pair[0], className: "sb-card" },
                h("div", { className: "sb-k" }, pair[1]),
                h("input", {
                  type: "number",
                  min: 1,
                  style: { width: "100%", minWidth: 0 },
                  value: form[pair[0]],
                  onChange: (e) => {
                    const next = Object.assign({}, form);
                    next[pair[0]] = e.target.value;
                    setForm(next);
                  }
                })
              )
            )
          ),
          h(
            "div",
            { className: "sb-row" },
            h("input", {
              value: form.casePath,
              placeholder: t("casePath"),
              onChange: (e) => {
                const next = Object.assign({}, form);
                next.casePath = e.target.value;
                setForm(next);
              }
            }),
            h(
              "button",
              {
                className: "sb-primary",
                disabled: busy || state.running,
                onClick: () => act("freeze-plan", {
                  maxCalls: form.maxCalls,
                  maxOutputTokens: form.maxOutputTokens,
                  perCallSeconds: form.perCallSeconds,
                  totalSeconds: form.totalSeconds,
                  casePath: form.casePath,
                  provider,
                  model
                })
              },
              t("freeze")
            )
          ),
          h(
            "div",
            { className: "sb-row" },
            h(
              "button",
              {
                className: "sb-primary",
                disabled: busy || state.running || !plan,
                onClick: () => act("start")
              },
              t("start")
            ),
            h(
              "button",
              { disabled: !state.running, onClick: () => act("stop") },
              t("stop")
            ),
            h(
              "span",
              { className: "sb-muted" },
              state.running ? t("running") : plan ? t("frozen") : t("notFrozen")
            )
          ),
          plan ? h(
            "div",
            { className: "sb-card" },
            h("div", { className: "sb-k" }, t("frozen")),
            h(
              "div",
              { className: "sb-v" },
              (plan.skillName || "") + " \xB7 " + plan.cases.length + " " + t("caseId")
            ),
            h(
              "p",
              { className: "sb-muted" },
              (plan.environment && plan.environment.provider || "") + " / " + (plan.environment && plan.environment.model || "") + " \xB7 " + t("planFingerprint") + "\uFF1A" + String(plan.fingerprint).slice(0, 16)
            ),
            h(
              "p",
              { className: "sb-muted" },
              t("maxCalls") + " " + plan.budget.maxCalls + " \xB7 " + t("maxTokens") + " " + plan.budget.maxOutputTokens
            ),
            plan.demo ? h("p", { className: "sb-muted" }, t("demo")) : null
          ) : null,
          run ? h(
            "div",
            null,
            h("h2", null, t("status")),
            h(
              "div",
              { className: "sb-grid" },
              metric(t("status"), label(run.status)),
              metric(t("progress"), run.completed + "/" + run.expectedCalls),
              metric(t("skillName"), run.skillName || ""),
              metric(
                t("planFingerprint"),
                String(run.planFingerprint || "").slice(0, 12)
              )
            )
          ) : null,
          h("p", { className: "sb-muted" }, t("limits"))
        );
      }
      return PlanView;
    }

    // client-src/views/reports.js
    function createReportsView(React, formatValue2) {
      const h = React.createElement;
      const metric = createMetric(React);
      function ReportsView({ t, state, busy, act, detail, setDetail }) {
        const report = state.report;
        const run = state.run;
        const label = (code) => t("st." + code) || code;
        const recordView = (r) => h(
          "div",
          { key: r.id, className: "sb-card", style: { marginTop: 12 } },
          h(
            "div",
            { className: "sb-row" },
            h(
              "strong",
              null,
              r.caseId + " \xB7 " + (r.group === "candidate" ? t("candidate") : t("control"))
            ),
            h("span", { className: "sb-tag" }, label(r.status)),
            r.spec !== null ? h(
              "span",
              { className: "sb-tag" },
              t("spec") + "\uFF1A" + (r.spec ? "\u2713" : "\u2717")
            ) : null,
            r.standards !== null ? h(
              "span",
              { className: "sb-tag" },
              t("standards") + "\uFF1A" + (r.standards ? "\u2713" : "\u2717")
            ) : null
          ),
          h(
            "p",
            { className: "sb-muted" },
            t("finish") + "\uFF1A" + (r.finishReason || "\u2014") + (r.error ? " \xB7 " + t("error") + "\uFF1A" + r.error : "")
          ),
          h("h3", null, t("raw")),
          h("pre", { className: "sb-pre" }, r.rawOutput || "\u2014"),
          h("h3", null, t("expected")),
          h("pre", { className: "sb-pre" }, formatValue2(r.expected))
        );
        return h(
          "section",
          null,
          h("h2", null, t("reports")),
          report ? h(
            "div",
            null,
            h(
              "div",
              { className: "sb-grid" },
              metric(
                t("recommend"),
                t("rc." + report.recommendation) || report.recommendation
              ),
              metric(
                t("spec"),
                report.control.specPasses + "/" + report.control.evaluable + " \xB7 " + report.candidate.specPasses + "/" + report.candidate.evaluable
              ),
              metric(
                t("standards"),
                report.control.standardsPasses + " \xB7 " + report.candidate.standardsPasses
              ),
              metric(
                t("coverage"),
                report.coverage.evaluable + "/" + report.coverage.expectedCalls
              )
            ),
            h(
              "p",
              { className: "sb-muted" },
              t("paired") + "\uFF1A" + report.paired.wins + " " + t("wins") + " / " + report.paired.ties + " " + t("ties") + " / " + report.paired.losses + " " + t("losses") + (report.reasons && report.reasons.length ? " \xB7 " + t("reasons") + "\uFF1A" + report.reasons.join(", ") : "")
            ),
            state.stale ? h("p", { className: "sb-notice" }, t("stale")) : null,
            report.scope && report.scope.synthetic ? h("p", { className: "sb-notice" }, t("demo")) : null,
            h("h3", null, t("records")),
            run && run.records.length ? h(
              "ul",
              { className: "sb-list" },
              run.records.map(
                (r) => h(
                  "li",
                  { key: r.id },
                  h(
                    "span",
                    null,
                    r.caseId + " \xB7 " + (r.group === "candidate" ? t("candidate") : t("control"))
                  ),
                  h(
                    "span",
                    null,
                    h("span", { className: "sb-tag" }, label(r.status)),
                    " ",
                    h(
                      "button",
                      {
                        onClick: () => setDetail(detail === r.id ? null : r.id)
                      },
                      t("open")
                    )
                  )
                )
              )
            ) : h("p", { className: "sb-muted" }, t("empty")),
            run && run.records.filter((r) => r.id === detail).map(recordView),
            h(
              "div",
              { className: "sb-row" },
              h(
                "button",
                { disabled: busy, onClick: () => act("copy-report") },
                t("copy")
              ),
              h(
                "button",
                { disabled: busy, onClick: () => act("export-report") },
                t("export")
              )
            )
          ) : h("p", { className: "sb-muted" }, t("empty")),
          state.runs && state.runs.length ? h(
            "div",
            null,
            h("h2", null, t("history")),
            h(
              "table",
              { className: "sb-table" },
              h(
                "thead",
                null,
                h(
                  "tr",
                  null,
                  h("th", null, t("start")),
                  h("th", null, t("skillName")),
                  h("th", null, t("modelId")),
                  h("th", null, t("status")),
                  h("th", null)
                )
              ),
              h(
                "tbody",
                null,
                state.runs.map(
                  (r) => h(
                    "tr",
                    { key: r.id },
                    h("td", null, r.startedAt),
                    h("td", null, r.skillName || ""),
                    h("td", null, (r.provider || "") + "/" + (r.model || "")),
                    h("td", null, label(r.status)),
                    h(
                      "td",
                      null,
                      h(
                        "button",
                        {
                          disabled: busy,
                          onClick: () => act("open-run", { runId: r.id })
                        },
                        t("open")
                      )
                    )
                  )
                )
              )
            )
          ) : null,
          h("p", { className: "sb-muted" }, t("privacy"))
        );
      }
      return ReportsView;
    }

    // client-src/views.js
    function createViews(React, formatValue2) {
      return {
        ObjectsView: createObjectsView(React),
        PlanView: createPlanView(React),
        ReportsView: createReportsView(React, formatValue2)
      };
    }

    // client-src/app.js
    function createApp(React, css) {
      const h = React.createElement;
      const { ObjectsView, PlanView, ReportsView } = createViews(
        React,
        formatValue
      );
      function App(props) {
        const t = props.t;
        const [state, setState] = React.useState(null), [tab, setTab] = React.useState("objects"), [error, setError] = React.useState(""), [toast, setToast] = React.useState(""), [busy, setBusy] = React.useState(false), [detail, setDetail] = React.useState(null), [path, setPath] = React.useState(""), [provider, setProvider] = React.useState(""), [model, setModel] = React.useState(""), [form, setForm] = React.useState({
          maxCalls: 10,
          maxOutputTokens: 1200,
          perCallSeconds: 60,
          totalSeconds: 600,
          casePath: ""
        });
        const session = React.useRef(sessionKey()), alive = React.useRef(true), timer = React.useRef(0), requestController = React.useRef(null);
        const adopt = React.useCallback((value) => {
          if (!alive.current) return;
          setState(value.state);
          if (value.state.settings) {
            setProvider(value.state.settings.provider || "");
            setModel(value.state.settings.model || "");
          }
        }, []);
        const poll = React.useCallback(() => {
          setError("");
          clearTimeout(timer.current);
          requestController.current?.abort();
          const controller = new AbortController();
          requestController.current = controller;
          api({ op: "state", sessionId: session.current }, controller.signal).then((value) => {
            if (!alive.current || requestController.current !== controller)
              return;
            setState(value.state);
            setError("");
            if (value.state.running)
              timer.current = setTimeout(() => poll(), 1500);
          }).catch((e) => {
            if (alive.current && requestController.current === controller && e.name !== "AbortError") {
              setError(e.message);
            }
          }).finally(() => {
            if (requestController.current === controller)
              requestController.current = null;
          });
        }, []);
        React.useEffect(() => {
          alive.current = true;
          poll();
          return () => {
            alive.current = false;
            clearTimeout(timer.current);
            requestController.current?.abort();
            requestController.current = null;
          };
        }, [poll]);
        const act = React.useCallback(
          async (action, args) => {
            setBusy(true);
            setError("");
            setToast("");
            clearTimeout(timer.current);
            requestController.current?.abort();
            const controller = new AbortController();
            requestController.current = controller;
            try {
              const value = await api(
                {
                  op: "act",
                  sessionId: session.current,
                  action,
                  args: args || {}
                },
                controller.signal
              );
              if (alive.current && requestController.current === controller) {
                setState(value.state);
                adopt(value);
                const effect = value.effect || {};
                if (effect.toast) setToast(effect.toast);
                if (value.state.running)
                  timer.current = setTimeout(() => poll(), 1500);
              }
            } catch (e) {
              if (alive.current && requestController.current === controller && e.name !== "AbortError") {
                setError(e.message);
              }
            } finally {
              if (requestController.current === controller) {
                requestController.current = null;
                if (alive.current) setBusy(false);
              }
            }
          },
          [adopt, poll]
        );
        if (!state)
          return h(
            "div",
            { className: "sb" },
            h("style", null, css),
            h(
              "div",
              { className: "sb-inner" },
              h("p", { className: "sb-muted" }, error || t("loading")),
              h("button", { onClick: poll, disabled: busy }, t("refresh"))
            )
          );
        const nav = (name) => h(
          "button",
          {
            key: name,
            onClick: () => {
              setTab(name);
              setDetail(null);
            },
            "aria-current": tab === name ? "page" : void 0
          },
          t(name)
        );
        return h(
          "div",
          { className: "sb" },
          h("style", null, css),
          h(
            "div",
            { className: "sb-inner" },
            h("h1", null, t("title")),
            h("p", { className: "sb-muted" }, t("intro")),
            h("div", { className: "sb-notice" }, state.notice || ""),
            toast ? h("p", { className: "sb-notice" }, toast) : null,
            error ? h(
              "p",
              { className: "sb-notice sb-bad" },
              t("failed") + "\uFF1A" + error
            ) : null,
            h(
              "nav",
              { className: "sb-nav", "aria-label": t("title") },
              nav("objects"),
              nav("plan"),
              nav("reports"),
              h(
                "button",
                { onClick: () => act("refresh"), disabled: busy },
                t("refresh")
              )
            ),
            tab === "objects" ? h(ObjectsView, { t, state, path, setPath, busy, act }) : tab === "plan" ? h(PlanView, {
              t,
              state,
              provider,
              setProvider,
              model,
              setModel,
              form,
              setForm,
              busy,
              act
            }) : h(ReportsView, { t, state, busy, act, detail, setDetail }),
            h(
              "p",
              { className: "sb-muted", style: { marginTop: 24 } },
              t("closeHint")
            )
          )
        );
      }
      return App;
    }

    // client-src/entry.js
    var LOCALE_NAMESPACE = "localSkillBench";
    var PLUGIN_ID = "skill-bench";
    function createPlugin(React) {
      const h = React.createElement;
      const App = createApp(React, styles_default);
      function Summary(props) {
        return h("span", null, props.t("title"));
      }
      function Panel(props) {
        if (props.view === "summary") {
          return h(Summary, { t: props.t, state: props.state });
        }
        return h(App, { t: props.t });
      }
      function Icon() {
        return h(
          "svg",
          {
            width: 24,
            height: 24,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 1.6,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": "true"
          },
          h("rect", { x: 3, y: 4, width: 18, height: 16, rx: 3 }),
          h("path", { d: "M7 15l3-4 2.5 3L15 11l2 4" }),
          h("path", { d: "M7 8h5" })
        );
      }
      return {
        inject: ["slots", "locale"],
        apply(ctx) {
          ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, { zh, en }));
          const translate = ctx.locale.bind(LOCALE_NAMESPACE);
          ctx.slots.inject(
            "main",
            () => ctx.slots.register(
              { name: "main", key: PLUGIN_ID, locale: LOCALE_NAMESPACE },
              Panel
            )
          );
          ctx.slots.inject(
            "sidebar.panellist",
            () => ctx.slots.register(
              {
                name: "sidebar.panellist",
                id: PLUGIN_ID,
                order: 24,
                label: () => translate("title"),
                locale: LOCALE_NAMESPACE
              },
              Icon
            )
          );
        }
      };
    }

    return module.exports.createPlugin(require('react'))
  },
})
