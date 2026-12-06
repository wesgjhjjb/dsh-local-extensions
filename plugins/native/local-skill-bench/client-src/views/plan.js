import { createMetric } from "./shared.js";

export function createPlanView(React) {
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
    act,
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
          (state.providers || []).map((p) =>
            h("option", { key: p.id, value: p.id }, p.name || p.id),
          ),
        ),
        h("span", { className: "sb-k" }, t("modelId")),
        h("input", {
          value: model,
          onChange: (e) => setModel(e.target.value),
        }),
        h(
          "button",
          { disabled: busy, onClick: () => act("default-model") },
          t("useDefault"),
        ),
        h(
          "button",
          { disabled: busy, onClick: () => act("models") },
          t("loadModels"),
        ),
        h(
          "button",
          {
            disabled: busy,
            onClick: () => act("set-model", { provider, model }),
          },
          t("saveModel"),
        ),
      ),
      state.models && state.models.length
        ? h(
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
                      model: e.target.value,
                    });
                },
              },
              h("option", { value: "" }, "—"),
              state.models
                .slice(0, 80)
                .map((m) =>
                  h(
                    "option",
                    { key: m.provider + "/" + m.id, value: m.id },
                    m.provider + " / " + (m.name || m.id),
                  ),
                ),
            ),
          )
        : null,
      h("h2", null, t("budget")),
      h(
        "div",
        { className: "sb-grid" },
        [
          ["maxCalls", t("maxCalls")],
          ["maxOutputTokens", t("maxTokens")],
          ["perCallSeconds", t("perCall")],
          ["totalSeconds", t("total")],
        ].map((pair) =>
          h(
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
              },
            }),
          ),
        ),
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
          },
        }),
        h(
          "button",
          {
            className: "sb-primary",
            disabled: busy || state.running,
            onClick: () =>
              act("freeze-plan", {
                maxCalls: form.maxCalls,
                maxOutputTokens: form.maxOutputTokens,
                perCallSeconds: form.perCallSeconds,
                totalSeconds: form.totalSeconds,
                casePath: form.casePath,
                provider,
                model,
              }),
          },
          t("freeze"),
        ),
      ),
      h(
        "div",
        { className: "sb-row" },
        h(
          "button",
          {
            className: "sb-primary",
            disabled: busy || state.running || !plan,
            onClick: () => act("start"),
          },
          t("start"),
        ),
        h(
          "button",
          { disabled: !state.running, onClick: () => act("stop") },
          t("stop"),
        ),
        h(
          "span",
          { className: "sb-muted" },
          state.running ? t("running") : plan ? t("frozen") : t("notFrozen"),
        ),
      ),
      plan
        ? h(
            "div",
            { className: "sb-card" },
            h("div", { className: "sb-k" }, t("frozen")),
            h(
              "div",
              { className: "sb-v" },
              (plan.skillName || "") +
                " · " +
                plan.cases.length +
                " " +
                t("caseId"),
            ),
            h(
              "p",
              { className: "sb-muted" },
              ((plan.environment && plan.environment.provider) || "") +
                " / " +
                ((plan.environment && plan.environment.model) || "") +
                " · " +
                t("planFingerprint") +
                "：" +
                String(plan.fingerprint).slice(0, 16),
            ),
            h(
              "p",
              { className: "sb-muted" },
              t("maxCalls") +
                " " +
                plan.budget.maxCalls +
                " · " +
                t("maxTokens") +
                " " +
                plan.budget.maxOutputTokens,
            ),
            plan.demo ? h("p", { className: "sb-muted" }, t("demo")) : null,
          )
        : null,
      run
        ? h(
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
                String(run.planFingerprint || "").slice(0, 12),
              ),
            ),
          )
        : null,
      h("p", { className: "sb-muted" }, t("limits")),
    );
  }
  return PlanView;
}
