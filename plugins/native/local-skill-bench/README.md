# Skill 验货台（local-skill-bench）

给一个 Skill 做**可复核的对照体检**：导入副本 → 冻结模型/任务/预算 → 有技能与无技能各跑一遍 → 按固定规则判分 → 出带原始证据的验货单。

手机原生、Harness Web 面板和 CLI 共用同一套工作流、试验内核与本地存储（`lib/workbench.js`、`lib/kernel.js`、`lib/report.js`、`lib/store.js`）。两种界面通过独立投影模块读取同一份报告（`lib/workbench-data.js`）。

- **手机原生**：dsh-go App 面板「Skill 验货台」，以及输入框胶囊「Skill验货」。
- **桌面 / 网页**：Harness Web UI 左侧栏「Skill 验货台」面板，走 `POST /api/skill-bench`。

## 它验证什么，不验证什么

做的是：把同一道题分别发给「只有基础提示」和「基础提示 + 候选 Skill 正文」两组，各一次独立请求；用预期答案做规格判定，用固定规则做标准判定（例如只允许一个干净 JSON）。

不做：自然触发（模型会不会自己想到用这个 Skill）、工具调用、Skill 自带脚本执行、完整 Agent 行为、多轮记忆、跨 Skill 干扰。导入的 Skill 脚本只做静态扫描，**不执行**。

所以结论只有四种，且只在证据足够时才给正面结论：

| 结论                    | 含义                                                   |
| ----------------------- | ------------------------------------------------------ |
| `improve`               | 限定场景内观察到改善，仍需真实任务复测                 |
| `no_effect`             | 未观察到明确额外收益                                   |
| `regression`            | 出现退步，看逐题证据                                   |
| `insufficient_evidence` | 证据不足（合成演示、缺题、有效结果不足、运行未完成等） |

内置演示题（`examples/cases.json`）标了 `provenance: "demo"`，用它跑出来的报告**永远**是 `insufficient_evidence`，原因里带 `synthetic_demo_evidence`。这是刻意的。

## 用法（手机）

1. 打开任意会话，点输入框上方的「Skill验货」胶囊，或从面板列表进入「Skill 验货台」。
2. **待验对象**：填本地路径（目录或 `SKILL.md`）后「导入并体检」，或点「导入示例」。导入只保存内容副本与指纹，不安装、不启用。
3. **试验计划**：选提供方与模型 ID，设预算（最多调用数、单次输出上限、单次/总时限），可填自己的用例 JSON（留空用 5 道演示题），然后「冻结并预览」。
4. 「开始对照」。面板可以关，运行会继续；点「立即停止」才会请求取消。
5. **验货单**：看结论、规格/标准两面结果、覆盖率、逐题原始输出；可「复制摘要」「导出证据」。

导出的文件在 `SKILL_BENCH_EXPORT_DIR`（默认 `/sdcard/Download/DSH-Go`）下的 `Skill验货单-<runId>/`，含 `report.md` 与 `evidence.json`。里面是原始任务和答案，自己保管。

## 用法（桌面 / 网页）

装好后在 Harness Web UI 左侧栏点「Skill 验货台」，界面与手机端字段一致：对象、计划与运行、报告三个页签；运行中每 1.5 秒刷新一次进度。模型列表来自宿主 `llm` 服务。

## 自定义用例格式

```json
{
  "title": "我的任务",
  "baseSystem": "只返回一个有效 JSON 值。",
  "cases": [
    {
      "id": "case-1",
      "title": "标题",
      "instruction": "题目要求",
      "input": "输入内容",
      "expected": { "key": "value" }
    }
  ]
}
```

`expected` 用于规格判定（深比较）；标准判定默认要求输出是单个干净 JSON、无多余文本。1–20 道题，文件上限 256 KiB。

## 命令行

```bash
node bin/skill-bench.mjs help
node bin/skill-bench.mjs inspect <Skill目录或SKILL.md>
node bin/skill-bench.mjs import  <Skill目录或SKILL.md>
node bin/skill-bench.mjs plan --skill <指纹> --cases <JSON> --provider <ID> --model <ID>
node bin/skill-bench.mjs demo --scenario improve|no-effect|regression|infra-error
node bin/skill-bench.mjs report <运行ID>
```

`demo` 用合成执行器，不调模型，只用来验证判分与报告链路。

## 数据位置

- 运行数据：`$DSH_HOME/dsh-go/data/local-skill-bench/`（快照、原始记录、设置）。
- 导出：`$SKILL_BENCH_EXPORT_DIR` 或 `/sdcard/Download/DSH-Go`。

## 工程结构与开发

`lib/case-suite.js` 统一校验自定义用例。`lib/workbench-data.js` 为手机与 Web 界面生成一致的运行和报告投影。Web 客户端源码位于 `client-src/`，其中 `app.js` 管理页面状态，`views/` 按对象、计划和报告划分界面，`transport.js` 管理请求，`locales.js` 和 `styles.css` 保存文案与样式。`build-client.mjs` 使用固定版本的 esbuild 生成宿主需要的 `lib/client.js`，保留 ModuleLoader 的直接插件描述符接口。包安装时保留构建产物和源码。

在插件目录运行：

```sh
npm ci
npm run verify
npm run test:contract
npm run check:contract -- --lang zh
npm pack --dry-run --json
```

本机 Web Profile 已通过目录链接指向此插件。宿主加载与本机验证边界见 `docs/verification.md`。

## 安装与更新

本机 dsh-go 插件目录为 `$DSH_HOME/dsh-go/plugins/local-skill-bench`。Harness Web Profile 通过目录链接引用此项目。新主机使用时，将解压后的项目目录放进 dsh-go 插件目录，再用 `dsh plugin --profile web add <项目绝对路径>` 登记 Web Profile。更新本机代码后，dsh-go 原生逻辑需重启 App 引擎；Harness Web 客户端需运行 `npm run build` 并由 Web 宿主重新载入。Web 开发热更新依赖 DSH checkout 中运行 `pnpm run dev:web`。

项目使用 npm 与 `package-lock.json`。开发环境安装依赖后运行构建和测试。Web client 的 `lib/client.js` 为生成产物，源码以 `client-src/` 为准。

`npm run build` 只构建客户端 bundle。实际 Web 页面需通过已认证的 DSH Web 宿主加载，原生视图也需在手机 App 验收。

## 边界与已知限制

- 只做独立文本对照，不覆盖自然触发、工具、脚本、多轮。
- 费用未知：本地证据边界拿不到计费数据，报告里 `costs.status` 恒为 `unknown`。
- 「停止」只保证不再发起新调用，上游是否已取消、是否已计费无法确认。
- 判分规则是确定性的，不理解语义等价（同义表述会被判失败）。
- 不沙箱隔离：被测 Skill 正文会原样进入提示，任务输入会发往所选模型服务。
