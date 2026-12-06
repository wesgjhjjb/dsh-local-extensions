import { api, sessionKey, formatValue } from "./transport.js";
import { createViews } from "./views.js";

export function createApp(React, css) {
  const h = React.createElement;
  const { ObjectsView, PlanView, ReportsView } = createViews(
    React,
    formatValue,
  );
  function App(props) {
    const t = props.t;
    const [state, setState] = React.useState(null),
      [tab, setTab] = React.useState("objects"),
      [error, setError] = React.useState(""),
      [toast, setToast] = React.useState(""),
      [busy, setBusy] = React.useState(false),
      [detail, setDetail] = React.useState(null),
      [path, setPath] = React.useState(""),
      [provider, setProvider] = React.useState(""),
      [model, setModel] = React.useState(""),
      [form, setForm] = React.useState({
        maxCalls: 10,
        maxOutputTokens: 1200,
        perCallSeconds: 60,
        totalSeconds: 600,
        casePath: "",
      });
    const session = React.useRef(sessionKey()),
      alive = React.useRef(true),
      timer = React.useRef(0),
      requestController = React.useRef(null);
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
      api({ op: "state", sessionId: session.current }, controller.signal)
        .then((value) => {
          if (!alive.current || requestController.current !== controller)
            return;
          setState(value.state);
          setError("");
          if (value.state.running)
            timer.current = setTimeout(() => poll(), 1500);
        })
        .catch((e) => {
          if (
            alive.current &&
            requestController.current === controller &&
            e.name !== "AbortError"
          ) {
            setError(e.message);
          }
        })
        .finally(() => {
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
              args: args || {},
            },
            controller.signal,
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
          if (
            alive.current &&
            requestController.current === controller &&
            e.name !== "AbortError"
          ) {
            setError(e.message);
          }
        } finally {
          if (requestController.current === controller) {
            requestController.current = null;
            if (alive.current) setBusy(false);
          }
        }
      },
      [adopt, poll],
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
          h("button", { onClick: poll, disabled: busy }, t("refresh")),
        ),
      );
    const nav = (name) =>
      h(
        "button",
        {
          key: name,
          onClick: () => {
            setTab(name);
            setDetail(null);
          },
          "aria-current": tab === name ? "page" : void 0,
        },
        t(name),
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
        error
          ? h(
              "p",
              { className: "sb-notice sb-bad" },
              t("failed") + "：" + error,
            )
          : null,
        h(
          "nav",
          { className: "sb-nav", "aria-label": t("title") },
          nav("objects"),
          nav("plan"),
          nav("reports"),
          h(
            "button",
            { onClick: () => act("refresh"), disabled: busy },
            t("refresh"),
          ),
        ),
        tab === "objects"
          ? h(ObjectsView, { t, state, path, setPath, busy, act })
          : tab === "plan"
            ? h(PlanView, {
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
              })
            : h(ReportsView, { t, state, busy, act, detail, setDetail }),
        h(
          "p",
          { className: "sb-muted", style: { marginTop: 24 } },
          t("closeHint"),
        ),
      ),
    );
  }
  return App;
}
