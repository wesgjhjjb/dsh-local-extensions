import { buildReport } from "./report.js";

const GROUP = { control: "无技能", candidate: "有技能" };
const STATUS = {
  running: "运行中",
  completed: "已结束",
  limited: "达到限制",
  stopped: "已停止",
  failed: "运行故障",
  interrupted: "上次中断",
  success: "通过",
  task_failed: "任务未过",
  infra_error: "基础设施故障",
  unverifiable: "无法核验",
  aborted: "已中止",
};
const RECOMMEND = {
  improve: "限定场景：本次样本观察到改善，仍需真实任务复测。",
  no_effect: "保留当前：本次未观察到明确额外收益。",
  regression: "暂不启用：本次出现退步，请查看逐题证据。",
  insufficient_evidence: "证据不足：先补齐任务、有效结果或重复运行。",
};
const clip = (s, n = 160) => String(s ?? "").slice(0, n);
const action = (id, args) => ({ id, args });

function selectRunContext(workbench, scope) {
  const session = workbench.session(scope);
  const selected =
    workbench.skills.find(
      (skill) => skill.fingerprint === workbench.selected,
    ) ?? null;
  const run =
    (session.runId &&
      workbench.runs.find((item) => item.id === session.runId)) ||
    workbench.activeResult ||
    workbench.runs[0] ||
    null;
  const report = run ? buildReport(run) : null;
  const records = run?.records ?? [];
  const expectedCalls =
    (run?.plan?.cases?.length ?? session.plan?.cases?.length ?? 0) * 2;
  return { session, selected, run, report, records, expectedCalls };
}

export function buildWorkbenchData(workbench, scope = {}) {
  const {
    session: st,
    selected,
    run,
    report,
    records,
    expectedCalls,
  } = selectRunContext(workbench, scope);
  const completed = records.filter((r) => r.status !== "running").length;
  const valid = (group, dimension) =>
    records.filter(
      (r) =>
        r.group === group &&
        ["success", "task_failed"].includes(r.status) &&
        r[dimension]?.passed === true,
    ).length;
  const attempts = (group) => records.filter((r) => r.group === group).length;
  const groupCost = (group) => {
    const items = records.filter((r) => r.group === group);
    const known = items.filter((r) => r.usage?.status === "known");
    const tokens = known.reduce(
      (sum, r) =>
        sum + (r.usage.inputTokens ?? 0) + (r.usage.outputTokens ?? 0),
      0,
    );
    const ms = items.reduce(
      (sum, r) =>
        sum +
        (r.endedAt
          ? Math.max(0, Date.parse(r.endedAt) - Date.parse(r.startedAt))
          : 0),
      0,
    );
    return `${GROUP[group]}：${(ms / 1000).toFixed(1)}秒；已回报${tokens} token（${known.length}/${items.length}次）`;
  };
  const stale =
    run &&
    ((workbench.selected &&
      run.plan.skill?.fingerprint !== workbench.selected) ||
      run.plan.environment?.provider !== workbench.settings.provider ||
      run.plan.environment?.model !== workbench.settings.model);
  const detail = records.find((r) => r.id === st.recordId);
  const outline = st.plan
    ? `已冻结 ${st.plan.cases.length}题 × 2组；最多${st.plan.budget.maxCalls}次调用；输出上限${st.plan.budget.maxOutputTokens} token/次。计划指纹：${st.plan.fingerprint.slice(0, 16)}。开始仅运行此冻结条件，修改后请重新冻结。${st.plan.provenance?.demo ? " 当前是内置演示题，不作为广泛收益证据。" : ""}`
    : "尚未冻结。留空用例路径将使用5道演示题；正式验货请换成自己的任务。";
  return {
    ...workbench.settings,
    importPath: "",
    notice: workbench.notice,
    skillItems: workbench.skills.slice(0, 40).map((s) => ({
      title:
        clip(s.name, 70) +
        (s.fingerprint === workbench.selected ? " · 已选" : ""),
      subtitle: `${s.supported ? "可做正文对照" : "存在未满足条件"} · ${s.fingerprint.slice(0, 12)}`,
      action: action("select-skill", { fingerprint: s.fingerprint }),
    })),
    overview: [
      ["待验对象", clip(selected?.name || "尚未导入", 100)],
      ["内容指纹", selected?.fingerprint?.slice(0, 20) ?? "—"],
      ["执行范围", "正文注入 · 独立请求 · 无工具"],
      ["未知脚本", "只检查，未执行"],
    ],
    findings: (selected?.findings ?? []).slice(0, 20).map((f) => ({
      title: clip(f.message, 180),
      subtitle: `${f.level} · ${f.code}`,
    })),
    discoveredItems: st.discovered
      .slice(st.skillPage * 10, (st.skillPage + 1) * 10)
      .map((s) => ({
        title: clip(s.name, 80),
        subtitle: "点按仅导入副本",
        action: action("import-local", { name: s.name }),
      })),
    providerOptions: workbench.providers
      .slice(0, 24)
      .map((p) => ({ label: clip(p.name ?? p.id, 100), value: p.id })),
    modelItems: st.models
      .slice(st.modelPage * 8, (st.modelPage + 1) * 8)
      .map((m) => ({
        title: clip(m.name ?? m.id, 120),
        subtitle: clip(m.id, 180),
        action: action("select-model", {
          provider: m.provider ?? workbench.settings.provider,
          model: m.id,
        }),
      })),
    planSummary: outline,
    caseItems: (st.plan?.cases ?? []).map((c) => ({
      title: clip(c.title ?? c.id, 100),
      subtitle: clip(c.instruction, 180),
    })),
    runStatus: run
      ? `${STATUS[run.status] ?? run.status} · ${completed}/${expectedCalls}`
      : "尚未开始",
    expectedCalls: Math.max(1, expectedCalls),
    completed,
    recommendation: !report
      ? "尚无验货单。"
      : `${stale ? "历史条件已不同；当前结论不可直接沿用。" : ""}${report.scope.synthetic ? "演示数据：不能证明真实模型收益。" : ""}${RECOMMEND[report.recommendation] ?? RECOMMEND.insufficient_evidence}`,
    reportScope: run
      ? [
          ["对象", clip(run.plan.skill?.name, 100)],
          [
            "模型",
            clip(
              `${run.plan.environment?.provider}/${run.plan.environment?.model}`,
              180,
            ),
          ],
          ["任务类型", "纯文本整理为JSON；明确加载"],
          ["运行时间", run.startedAt],
          ["计划指纹", run.plan.fingerprint?.slice(0, 20) ?? "—"],
          ["记录", run.id],
        ]
      : [["状态", "尚未运行"]],
    specSummary: run
      ? `无${valid("control", "spec")}/${attempts("control")} · 有${valid("candidate", "spec")}/${attempts("candidate")}`
      : "—",
    standardsSummary: run
      ? `无${valid("control", "standards")}/${attempts("control")} · 有${valid("candidate", "standards")}/${attempts("candidate")}`
      : "—",
    coverageSummary: run
      ? `${run.plan.cases.length}类任务，各1次；胜${report.spec.paired.wins}／平${report.spec.paired.ties}／负${report.spec.paired.losses}。已尝试${records.length}/${expectedCalls}，故障或无法核验${records.filter((r) => !["success", "task_failed", "running"].includes(r.status)).length}。小样本不能支持全局启用。`
      : "覆盖范围尚未建立。",
    costSummary: run
      ? `${groupCost("control")}\n${groupCost("candidate")}\n费用未知；输入token没有精确硬上限；人工返工未采集；远端取消与内部重试未确认。`
      : "费用与用量尚未采集。",
    recordItems: records.slice(0, 40).map((r) => ({
      title: clip(
        `${r.caseId} · ${GROUP[r.group]} · ${STATUS[r.status] ?? r.status}`,
        150,
      ),
      subtitle: `规格${r.spec?.passed === true ? "过" : r.spec?.passed === false ? "未过" : "未知"}／标准${r.standards?.passed === true ? "过" : r.standards?.passed === false ? "未过" : "未知"}`,
      action: action("record", { recordId: r.id }),
    })),
    recordDetail: detail
      ? `执行记录 ${detail.id}\n预期：${clip(JSON.stringify(detail.expected), 1500)}\n原始输出：\n${clip(detail.rawOutput ?? "未取得结果", 4000)}\n${detail.rawOutput?.length > 4000 ? "面板节选；导出证据可读完整原文。" : ""}\n状态：${STATUS[detail.status] ?? detail.status}`
      : "点按逐题记录查看输出；完整原始证据保存在本地。",
    runItems: workbench.runs
      .slice(st.runPage * 8, (st.runPage + 1) * 8)
      .map((r) => ({
        title: clip(
          `${r.plan?.skill?.name ?? "未知对象"} · ${STATUS[r.status] ?? r.status}`,
          140,
        ),
        subtitle: r.startedAt,
        action: action("open-run", { runId: r.id }),
      })),
  };
}

export function buildDesktopState(workbench, scope = {}) {
  const {
    session: st,
    selected,
    run,
    report,
    records,
    expectedCalls,
  } = selectRunContext(workbench, scope);
  const groupOf = (group) => {
    const rows = records.filter((r) => r.group === group);
    const evaluable = rows.filter((r) =>
      ["success", "task_failed"].includes(r.status),
    );
    return {
      attempts: rows.length,
      evaluable: evaluable.length,
      specPasses: evaluable.filter((r) => r.spec?.passed === true).length,
      standardsPasses: evaluable.filter((r) => r.standards?.passed === true)
        .length,
    };
  };
  return {
    notice: workbench.notice,
    running: Boolean(workbench.active),
    busy: workbench.busy,
    settings: { ...workbench.settings },
    selected,
    skills: workbench.skills.slice(0, 60).map((s) => ({
      name: s.name,
      description: s.description,
      fingerprint: s.fingerprint,
      supported: s.supported,
      sourcePath: s.sourcePath,
      createdAt: s.createdAt,
      findings: (s.findings ?? []).slice(0, 20),
    })),
    providers: workbench.providers
      .slice(0, 40)
      .map((p) => ({ id: p.id, name: p.name ?? p.id })),
    discovered: st.discovered.slice(0, 60),
    models: st.models.slice(0, 200).map((m) => ({
      id: m.id,
      name: m.name ?? m.id,
      provider: m.provider ?? workbench.settings.provider,
    })),
    plan: st.plan
      ? {
          cases: st.plan.cases.map((c) => ({
            id: c.id,
            title: c.title ?? c.id,
            instruction: c.instruction,
          })),
          budget: st.plan.budget,
          fingerprint: st.plan.fingerprint,
          environment: {
            provider: st.plan.environment?.provider ?? null,
            model: st.plan.environment?.model ?? null,
          },
          demo: Boolean(st.plan.provenance?.demo),
          skillName: st.plan.skill?.name ?? null,
          skillFingerprint: st.plan.skill?.fingerprint ?? null,
        }
      : null,
    run: run
      ? {
          id: run.id,
          status: run.status,
          startedAt: run.startedAt,
          endedAt: run.endedAt ?? null,
          skillName: run.plan?.skill?.name ?? null,
          provider: run.plan?.environment?.provider ?? null,
          model: run.plan?.environment?.model ?? null,
          planFingerprint: run.plan?.fingerprint ?? null,
          caseCount: run.plan?.cases?.length ?? 0,
          expectedCalls,
          completed: records.filter((r) => r.status !== "running").length,
          records: records.slice(0, 60).map((r) => ({
            id: r.id,
            caseId: r.caseId,
            group: r.group,
            status: r.status,
            startedAt: r.startedAt,
            endedAt: r.endedAt ?? null,
            spec: r.spec?.passed ?? null,
            standards: r.standards?.passed ?? null,
            finishReason: r.finishReason ?? null,
            error: r.error
              ? typeof r.error === "object"
                ? (r.error.message ?? r.error.code ?? "error")
                : String(r.error)
              : null,
            usage: r.usage ?? null,
            toolCalls: Array.isArray(r.toolCalls) ? r.toolCalls.length : 0,
            rawOutput:
              typeof r.rawOutput === "string"
                ? r.rawOutput.slice(0, 20000)
                : null,
            expected: r.expected ?? null,
          })),
        }
      : null,
    report: report
      ? {
          recommendation: report.recommendation,
          reasons: report.reasons,
          scope: report.scope,
          control: groupOf("control"),
          candidate: groupOf("candidate"),
          paired: report.spec.paired,
          coverage: report.coverage,
          costs: report.costs,
        }
      : null,
    stale: Boolean(
      run &&
        ((workbench.selected &&
          run.plan?.skill?.fingerprint !== workbench.selected) ||
          run.plan?.environment?.provider !== workbench.settings.provider ||
          run.plan?.environment?.model !== workbench.settings.model),
    ),
    runs: workbench.runs.slice(0, 40).map((r) => ({
      id: r.id,
      status: r.status,
      startedAt: r.startedAt,
      skillName: r.plan?.skill?.name ?? null,
      provider: r.plan?.environment?.provider ?? null,
      model: r.plan?.environment?.model ?? null,
      caseCount: r.plan?.cases?.length ?? 0,
    })),
    demoCasePath: "examples/cases.json",
  };
}
