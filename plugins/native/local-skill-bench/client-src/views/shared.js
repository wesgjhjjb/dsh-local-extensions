export function createMetric(React) {
  const h = React.createElement;
  return (label, value) =>
    h(
      "div",
      { className: "sb-card", key: label },
      h("div", { className: "sb-k" }, label),
      h("div", { className: "sb-v" }, value),
    );
}
