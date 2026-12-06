export function createObjectsView(React) {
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
          onChange: (e) => setPath(e.target.value),
        }),
        h(
          "button",
          {
            disabled: busy,
            onClick: () => act("import-skill", { importPath: path }),
          },
          t("import"),
        ),
        h(
          "button",
          { disabled: busy, onClick: () => act("import-example") },
          t("importDemo"),
        ),
        h(
          "button",
          { disabled: busy, onClick: () => act("discover") },
          t("discover"),
        ),
      ),
      state.discovered && state.discovered.length
        ? h(
            "div",
            null,
            h("h3", null, t("discovered")),
            h(
              "ul",
              { className: "sb-list" },
              state.discovered.slice(0, 40).map((s) =>
                h(
                  "li",
                  { key: s.name },
                  h("span", null, s.name),
                  h(
                    "button",
                    {
                      disabled: busy,
                      onClick: () => act("import-local", { name: s.name }),
                    },
                    t("pick"),
                  ),
                ),
              ),
            ),
          )
        : null,
      selected
        ? h(
            "div",
            { className: "sb-card", style: { marginTop: 12 } },
            h("div", { className: "sb-k" }, t("selected")),
            h("div", { className: "sb-v" }, selected.name),
            h("p", { className: "sb-muted" }, selected.description || ""),
            h(
              "p",
              { className: "sb-muted" },
              t("fingerprint") +
                "：" +
                String(selected.fingerprint).slice(0, 24) +
                " · " +
                (selected.supported ? t("supported") : t("unsupported")),
            ),
            h(
              "p",
              { className: "sb-muted" },
              t("source") + "：" + (selected.sourcePath || ""),
            ),
            selected.findings && selected.findings.length
              ? h(
                  "div",
                  null,
                  h("h3", null, t("findings")),
                  h(
                    "ul",
                    { className: "sb-list" },
                    selected.findings
                      .slice(0, 10)
                      .map((f, i) =>
                        h(
                          "li",
                          { key: i },
                          h("span", null, f.message),
                          h("span", { className: "sb-tag" }, f.level),
                        ),
                      ),
                  ),
                )
              : null,
          )
        : h(
            "p",
            { className: "sb-muted", style: { marginTop: 12 } },
            t("none"),
          ),
      state.skills && state.skills.length
        ? h(
            "div",
            null,
            h("h3", null, t("objects")),
            h(
              "ul",
              { className: "sb-list" },
              state.skills.slice(0, 30).map((s) =>
                h(
                  "li",
                  { key: s.fingerprint },
                  h(
                    "span",
                    null,
                    s.name + " · " + String(s.fingerprint).slice(0, 12),
                  ),
                  h(
                    "button",
                    {
                      disabled:
                        busy ||
                        (selected && s.fingerprint === selected.fingerprint),
                      onClick: () =>
                        act("select-skill", {
                          fingerprint: s.fingerprint,
                        }),
                    },
                    selected && s.fingerprint === selected.fingerprint
                      ? t("selected")
                      : t("open"),
                  ),
                ),
              ),
            ),
          )
        : null,
    );
  }
  return ObjectsView;
}
