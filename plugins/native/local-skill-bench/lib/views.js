const bind = (key) => ({ $: `data.${key}` });
const actions = (...items) => ({
  type: "actions",
  items: items.map(([label, action, icon]) => ({
    label,
    action,
    ...(icon ? { icon } : {}),
  })),
});
const text = (value) => ({ type: "text", text: value });
const field = (label, key, extra = {}) => ({
  type: "textField",
  label,
  bind: `data.${key}`,
  maxLength: 500,
  ...extra,
});
const numeric = (label, key, min, max) => ({
  type: "number",
  label,
  bind: `data.${key}`,
  min,
  max,
  step: 1,
});

export function buildView({ page = "objects", supportsForms = true } = {}) {
  const children = [
    { type: "callout", text: bind("notice"), tone: "info" },
    actions(
      ["待验对象", "objects-page", "skill"],
      ["试验计划", "plan-page", "plan"],
      ["验货单", "reports-page", "document"],
      ["刷新", "refresh", "refresh"],
    ),
  ];
  if (!supportsForms) {
    children.push(
      text(
        "当前 App 未声明表单能力。可把本地 Skill 路径写到聊天输入框，再点上方“导入Skill路径”；升级 App 后可在面板配置模型、任务与预算。",
      ),
      { type: "keyValue", items: bind("overview") },
      { type: "list", items: bind("skillItems") },
      actions(
        ["查看验货单", "reports-page", "document"],
        ["立即停止", "stop", "stop"],
      ),
    );
    return { type: "stack", title: "Skill 验货台", children };
  }
  if (page === "objects") {
    children.push(
      text("只导入副本，不安装或启用待测 Skill。脚本不会执行。"),
      {
        type: "form",
        label: "导入目录或 SKILL.md",
        submit: "import-skill",
        submitLabel: "导入并体检",
        children: [
          field("本地路径", "importPath", {
            placeholder: "/…/skill-name/SKILL.md",
          }),
        ],
      },
      actions(
        ["本机Skill", "discover", "search"],
        ["导入示例", "import-example", "book"],
      ),
      { type: "text", text: "已导入对象" },
      { type: "list", items: bind("skillItems") },
      { type: "keyValue", items: bind("overview") },
      { type: "list", items: bind("findings") },
      { type: "list", items: bind("discoveredItems") },
      actions(["上一批", "skills-prev"], ["下一批", "skills-next"]),
    );
  } else if (page === "plan") {
    children.push(
      {
        type: "callout",
        text: "开始后，基础提示、任务输入及候选 Skill 正文会发往所选模型服务。预期答案只在本地验收，不发送给模型。",
        tone: "warn",
      },
      { type: "keyValue", items: bind("overview") },
      actions(
        ["使用默认模型", "default-model", "model"],
        ["载入模型列表", "models", "list"],
      ),
      { type: "list", items: bind("modelItems") },
      actions(["上一批模型", "models-prev"], ["下一批模型", "models-next"]),
      {
        type: "form",
        label: "冻结试验条件",
        submit: "freeze-plan",
        submitLabel: "冻结并预览",
        children: [
          {
            type: "select",
            label: "提供方",
            bind: "data.provider",
            options: bind("providerOptions"),
          },
          field("模型 ID", "model", { maxLength: 200 }),
          field("用例 JSON 文件（留空用演示题）", "casePath"),
          numeric("最多调用数", "maxCalls", 2, 40),
          numeric("每次最大输出 token", "maxOutputTokens", 64, 8192),
          numeric("每次时限（秒）", "perCallSeconds", 1, 120),
          numeric("总时限（秒）", "totalSeconds", 1, 600),
        ],
      },
      { type: "callout", text: bind("planSummary"), tone: "info" },
      { type: "list", items: bind("caseItems") },
      text(
        "货币费用未知；调用数和时间由程序限制，输出 token 上限交给模型接口。网关内部重试、远端缓存及取消后的费用不可确认。",
      ),
      actions(["开始对照", "start", "play"], ["立即停止", "stop", "stop"]),
      {
        type: "progress",
        value: bind("completed"),
        max: bind("expectedCalls"),
        label: bind("runStatus"),
      },
    );
  } else {
    children.push(
      { type: "callout", text: bind("recommendation"), tone: "info" },
      { type: "keyValue", items: bind("reportScope") },
      {
        type: "row",
        children: [
          {
            type: "metric",
            label: "规格结果",
            value: bind("specSummary"),
            caption: "仅完整可核验执行",
          },
          {
            type: "metric",
            label: "标准结果",
            value: bind("standardsSummary"),
            caption: "与规格分开判定",
          },
        ],
      },
      text(bind("coverageSummary")),
      text(bind("costSummary")),
      {
        type: "progress",
        value: bind("completed"),
        max: bind("expectedCalls"),
        label: bind("runStatus"),
      },
      actions(
        ["立即停止", "stop", "stop"],
        ["复制摘要", "copy-report", "copy"],
        ["导出证据", "export-report", "save"],
      ),
      { type: "list", items: bind("recordItems") },
      text(bind("recordDetail")),
      text("历史验货单（只适用于记录的环境与任务）"),
      { type: "list", items: bind("runItems") },
      actions(["上一批报告", "runs-prev"], ["下一批报告", "runs-next"]),
    );
  }
  return {
    v: 2,
    type: "stack",
    title: "Skill 验货台",
    accent: "app",
    children,
  };
}
