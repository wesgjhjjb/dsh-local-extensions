import { zh, en } from "./locales.js";
import styles from "./styles.css";
import { createApp } from "./app.js";

const LOCALE_NAMESPACE = "localSkillBench";
const PLUGIN_ID = "skill-bench";

export function createPlugin(React) {
  const h = React.createElement;
  const App = createApp(React, styles);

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
        "aria-hidden": "true",
      },
      h("rect", { x: 3, y: 4, width: 18, height: 16, rx: 3 }),
      h("path", { d: "M7 15l3-4 2.5 3L15 11l2 4" }),
      h("path", { d: "M7 8h5" }),
    );
  }

  return {
    inject: ["slots", "locale"],
    apply(ctx) {
      ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, { zh, en }));
      const translate = ctx.locale.bind(LOCALE_NAMESPACE);
      ctx.slots.inject("main", () =>
        ctx.slots.register(
          { name: "main", key: PLUGIN_ID, locale: LOCALE_NAMESPACE },
          Panel,
        ),
      );
      ctx.slots.inject("sidebar.panellist", () =>
        ctx.slots.register(
          {
            name: "sidebar.panellist",
            id: PLUGIN_ID,
            order: 24,
            label: () => translate("title"),
            locale: LOCALE_NAMESPACE,
          },
          Icon,
        ),
      );
    },
  };
}
