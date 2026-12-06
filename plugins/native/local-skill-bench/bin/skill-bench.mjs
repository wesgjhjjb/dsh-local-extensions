#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { inspectSkill } from "../lib/importer.js";
import { freezePlan, startExperiment } from "../lib/kernel.js";
import { BenchStore } from "../lib/store.js";
import { buildReport, renderMarkdown } from "../lib/report.js";
import { readCaseSuite } from "../lib/case-suite.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const usage = `Skill 验货台（本地命令）
  inspect <Skill目录或SKILL.md>       仅体检
  import <Skill目录或SKILL.md>        保存内容副本
  plan --skill <指纹> --cases <JSON> --provider <ID> --model <ID>
  demo --scenario improve|no-effect|regression|infra-error
  report <运行ID>                    打印验货单
选项：--data <目录>；demo可用 --out <导出目录>
真实模型对照请在 App 的“Skill 验货台”面板开始。
演示使用合成执行器，不调用模型，也不能证明模型收益。`;

export async function main(argv = process.argv.slice(2)) {
  const command = argv[0];
  const options = {};
  const positional = [];
  for (let i = 1; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      if (!argv[i + 1] || argv[i + 1].startsWith("--"))
        throw new Error("选项缺少值");
      options[argv[i].slice(2)] = argv[++i];
    } else positional.push(argv[i]);
  }
  const home = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  const store = new BenchStore(
    options.data || path.join(home, "dsh-go/data/local-skill-bench"),
  );
  if (!command || command === "help" || command === "--help") return usage;
  if (command === "inspect" || command === "import") {
    if (!positional[0]) throw new Error("需要本地Skill路径");
    const skill = await inspectSkill(positional[0]);
    if (command === "import") await store.saveSkill(skill);
    return JSON.stringify(
      {
        name: skill.name,
        fingerprint: skill.fingerprint,
        supported: skill.supported,
        files: skill.files.map(({ path, bytes, sha256 }) => ({
          path,
          bytes,
          sha256,
        })),
        findings: skill.findings,
        scriptsExecuted: false,
      },
      null,
      2,
    );
  }
  if (command === "plan") {
    if (!options.skill || !options.cases || !options.provider || !options.model)
      throw new Error("plan需要skill、cases、provider和model选项");
    const suite = await readCaseSuite(options.cases);
    const skill = await store.getSkill(options.skill);
    return JSON.stringify(
      freezePlan({
        skill,
        cases: suite.cases,
        baseSystem: suite.baseSystem || "只返回有效JSON。",
        environment: {
          provider: options.provider,
          model: options.model,
          adapter: "dsh-llm-text-v1",
          tools: [],
        },
        budget: {
          maxCalls: suite.cases.length * 2,
          maxOutputTokens: 1200,
          perCallTimeoutMs: 60000,
          totalTimeoutMs: 600000,
        },
        provenance: {
          source: path.resolve(options.cases),
          demo: suite.provenance === "demo" || suite.provenance?.demo === true,
        },
      }),
      null,
      2,
    );
  }
  if (command === "report") {
    if (!positional[0]) throw new Error("需要运行ID");
    return renderMarkdown(await store.getRun(positional[0]));
  }
  if (command === "demo") {
    const scenario = options.scenario || "improve";
    if (
      !["improve", "no-effect", "regression", "infra-error"].includes(scenario)
    )
      throw new Error("未知演示场景");
    const skill = await inspectSkill(path.join(root, "examples/sample-skill"));
    const suite = JSON.parse(
      await readFile(path.join(root, "examples/cases.json"), "utf8"),
    );
    const plan = freezePlan({
      skill,
      cases: suite.cases,
      baseSystem: suite.baseSystem,
      environment: {
        provider: "synthetic",
        model: scenario,
        adapter: "synthetic-test-only",
        tools: [],
      },
      budget: {
        maxCalls: 10,
        maxOutputTokens: 1200,
        perCallTimeoutMs: 1000,
        totalTimeoutMs: 10000,
      },
      provenance: {
        demo: true,
        source: "built-in-synthetic-executor",
        scenario,
      },
    });
    const answers = new Map(
      suite.cases.map((item) => [item.id, item.expected]),
    );
    const task = startExperiment(
      plan,
      {
        async execute({ caseId, group }) {
          if (scenario === "infra-error" && group === "control")
            return {
              text: "",
              finishReason: "error",
              error: {
                code: "SYNTHETIC_GATEWAY_ERROR",
                message: "模拟网关故障",
              },
            };
          const pass =
            scenario === "no-effect" ||
            (scenario === "improve"
              ? group === "candidate"
              : group === "control");
          return {
            text: JSON.stringify(
              pass ? answers.get(caseId) : { syntheticWrongAnswer: true },
            ),
            finishReason: "stop",
          };
        },
      },
      { persist: (run) => store.saveRun(run) },
    );
    const run = await task.done;
    const report = buildReport(run);
    if (options.out) {
      const folder = path.resolve(options.out);
      await mkdir(folder, { recursive: true });
      await writeFile(
        path.join(folder, "演示-不代表模型收益.md"),
        renderMarkdown(run),
        { mode: 0o600 },
      );
      await writeFile(
        path.join(folder, "synthetic-evidence.json"),
        JSON.stringify(run, null, 2),
        { mode: 0o600 },
      );
    }
    return JSON.stringify(
      {
        synthetic: true,
        warning: "合成演示，不代表真实模型收益。",
        runId: run.id,
        scenario,
        status: run.status,
        recommendation: report.recommendation,
        paired: report.spec.paired,
        coverage: report.coverage,
      },
      null,
      2,
    );
  }
  throw new Error("未知命令；运行help查看用法");
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main()
    .then((value) => console.log(value))
    .catch((error) => {
      console.error(String(error?.message ?? error));
      process.exitCode = 1;
    });
}
