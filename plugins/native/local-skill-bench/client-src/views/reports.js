import { createMetric } from "./shared.js";

export function createReportsView(React, formatValue) {
  const h = React.createElement;
  const metric = createMetric(React);
  function ReportsView({ t, state, busy, act, detail, setDetail }) {
    const report = state.report;
    const run = state.run;
    const label = (code) => t("st." + code) || code;
    const recordView = (r) =>
      h(
        "div",
        { key: r.id, className: "sb-card", style: { marginTop: 12 } },
        h(
          "div",
          { className: "sb-row" },
          h(
            "strong",
            null,
            r.caseId +
              " · " +
              (r.group === "candidate" ? t("candidate") : t("control")),
          ),
          h("span", { className: "sb-tag" }, label(r.status)),
          r.spec !== null
            ? h(
                "span",
                { className: "sb-tag" },
                t("spec") + "：" + (r.spec ? "✓" : "✗"),
              )
            : null,
          r.standards !== null
            ? h(
                "span",
                { className: "sb-tag" },
                t("standards") + "：" + (r.standards ? "✓" : "✗"),
              )
            : null,
        ),
        h(
          "p",
          { className: "sb-muted" },
          t("finish") +
            "：" +
            (r.finishReason || "—") +
            (r.error ? " · " + t("error") + "：" + r.error : ""),
        ),
        h("h3", null, t("raw")),
        h("pre", { className: "sb-pre" }, r.rawOutput || "—"),
        h("h3", null, t("expected")),
        h("pre", { className: "sb-pre" }, formatValue(r.expected)),
      );
    return h(
      "section",
      null,
      h("h2", null, t("reports")),
      report
        ? h(
            "div",
            null,
            h(
              "div",
              { className: "sb-grid" },
              metric(
                t("recommend"),
                t("rc." + report.recommendation) || report.recommendation,
              ),
              metric(
                t("spec"),
                report.control.specPasses +
                  "/" +
                  report.control.evaluable +
                  " · " +
                  report.candidate.specPasses +
                  "/" +
                  report.candidate.evaluable,
              ),
              metric(
                t("standards"),
                report.control.standardsPasses +
                  " · " +
                  report.candidate.standardsPasses,
              ),
              metric(
                t("coverage"),
                report.coverage.evaluable + "/" + report.coverage.expectedCalls,
              ),
            ),
            h(
              "p",
              { className: "sb-muted" },
              t("paired") +
                "：" +
                report.paired.wins +
                " " +
                t("wins") +
                " / " +
                report.paired.ties +
                " " +
                t("ties") +
                " / " +
                report.paired.losses +
                " " +
                t("losses") +
                (report.reasons && report.reasons.length
                  ? " · " + t("reasons") + "：" + report.reasons.join(", ")
                  : ""),
            ),
            state.stale ? h("p", { className: "sb-notice" }, t("stale")) : null,
            report.scope && report.scope.synthetic
              ? h("p", { className: "sb-notice" }, t("demo"))
              : null,
            h("h3", null, t("records")),
            run && run.records.length
              ? h(
                  "ul",
                  { className: "sb-list" },
                  run.records.map((r) =>
                    h(
                      "li",
                      { key: r.id },
                      h(
                        "span",
                        null,
                        r.caseId +
                          " · " +
                          (r.group === "candidate"
                            ? t("candidate")
                            : t("control")),
                      ),
                      h(
                        "span",
                        null,
                        h("span", { className: "sb-tag" }, label(r.status)),
                        " ",
                        h(
                          "button",
                          {
                            onClick: () =>
                              setDetail(detail === r.id ? null : r.id),
                          },
                          t("open"),
                        ),
                      ),
                    ),
                  ),
                )
              : h("p", { className: "sb-muted" }, t("empty")),
            run && run.records.filter((r) => r.id === detail).map(recordView),
            h(
              "div",
              { className: "sb-row" },
              h(
                "button",
                { disabled: busy, onClick: () => act("copy-report") },
                t("copy"),
              ),
              h(
                "button",
                { disabled: busy, onClick: () => act("export-report") },
                t("export"),
              ),
            ),
          )
        : h("p", { className: "sb-muted" }, t("empty")),
      state.runs && state.runs.length
        ? h(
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
                  h("th", null),
                ),
              ),
              h(
                "tbody",
                null,
                state.runs.map((r) =>
                  h(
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
                          onClick: () => act("open-run", { runId: r.id }),
                        },
                        t("open"),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          )
        : null,
      h("p", { className: "sb-muted" }, t("privacy")),
    );
  }
  return ReportsView;
}
