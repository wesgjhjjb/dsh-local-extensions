# 插件架构

## 目标载体

AI 插件急诊室是 DSH Harness 的 Cordis bundle。宿主清单由 `cordis.patch.yml` 引入 `@local/ai-plugin-clinic/visual`，网页面板由 `client.js` 注册。这个包没有 dsh-go 原生 UI 清单，也不修改 Harness 页面 DOM。

## 模块与职责

- `index.js` 是宿主适配器，注册 `plugin_clinic` 工具、`/api/ai-plugin-clinic` 路由和 `/clinic` 命令，并管理 clinic 生命周期。
- `operations.js` 是统一操作契约，定义 JSON Schema，并在工具以外的入口执行相同的运行时校验。
- `clinic.js` 实现扫描任务、并发互斥、取消、报告历史、处理状态与分页查询。
- `host-sources.js` 从宿主清单及明确配置的本地目录发现扫描根，不调用未知 Skill provider。
- `scanner/index.js` 对有限大小的本地文本做静态分析，不执行被检查内容。
- `privacy.js` 处理报告数据的凭据过滤、导出路径别名和 Markdown 序列化。
- `presentation.js` 把统一操作结果转换为工具卡和命令可读文本。
- `client.js` 通过正式 Cordis Client slots 提供面板，所有数据操作都调用同一 HTTP 路由。

## 数据流与持久化

宿主适配器把工具、HTTP 和命令请求交给 `clinic.operate`。面板请求同一组操作。扫描输入来自 `collectSources`，扫描快照由 `scanInventory` 返回，再由 clinic 保存到 `$DSH_HOME/data/ai-plugin-clinic/<profile>/`。报告持久化前先过滤常见凭据。导出报告额外替换本机路径。

扫描只读本机受支持来源。报告中的缺口和跳过项会保留为覆盖信息。未观测到的运行状态仍为未知。语义候选、同名对象或内容重复不会触发删除、停用或自动修复。

## 源码与运行副本

仓库根目录中的宿主运行模块是唯一源码。`build.mjs` 根据固定的 `runtimeFiles` 清单生成 `runtime/visual/`。宿主清单继续从该目录加载运行入口。生成副本不手工编辑，`npm run build:check` 会检查缺失、差异和多余 JavaScript 文件，且不会改写文件。

历史目录 `runtime/release/` 不属于当前构建输入或 npm 发布清单。它仍保留在工作区作为旧版本材料。普通构建会保留并报告清单外文件；确认这些文件是过期生成物后，可显式运行 `npm run build:clean` 删除 `runtime/visual/` 中清单外的 JavaScript 文件。

## 契约与接缝

`operationSchema` 描述工具参数，`validateOperation` 在 clinic 与 HTTP 入口校验同一组字段和限制。当前 DSH Host 的工具 schema 只支持有限 JSON Schema 关键字，因此 schema 保留 object、properties、required、enum、additionalProperties 和描述。范围、长度、字符格式及动作必需字段由 `validateOperation` 在执行前校验。Cordis 注册通过 `apply(ctx, config)` 集成。测试用最小宿主夹具驱动公开注册入口，并验证工具、HTTP、命令、清理函数与 clinic 的行为。

## 开发与发布

Node.js 22 或更高版本用于开发和运行。运行时依赖为 `yaml` 与 `semver`。Prettier 仅用于开发期格式化，不作为运行时依赖。

```sh
npm ci --ignore-scripts
npm run format
npm run build
npm run verify
npm pack --dry-run
```

`npm run verify` 检查源码格式、JavaScript 语法、生成副本和实际 npm 文件清单，并运行全部测试。`prepack` 自动执行该门禁。包内不包含测试、`node_modules`、历史 `runtime/release/` 或私人扫描报告。

## 明确的能力边界

插件不运行被检包、安装脚本、hooks、自检脚本、MCP server、迁移或动态 YAML。诊断只生成静态验证计划。自动试修、启停、应用和恢复仍未实现。桌面/移动端实际视觉验收与 Windows/macOS 真机运行需分别验证，不能由本机 Node 测试代替。
