# AI 插件急诊室

DSH Harness 插件维护工作台。当前实现本地只读扫描：把安装来源、运行清单、问题证据与建议放在一个独立面板里。

## 打开与使用

安装并启用后，网页侧栏出现「AI 插件急诊室」入口。也可在「插件 → AI 插件急诊室」的详情内打开工作台。

1. 点「一键全面扫描」。扫描读取本地插件、Skill 和配置的受支持文本，不试运行被检代码。
2. 在「总览」查看覆盖根、跳过、失败与缺口；“部分完成”表示仍有未覆盖能力或来源。
3. 在「插件与 Skill」查看磁盘清单、作用域和已知状态；未知不代表未安装、不可用或已调用。
4. 在「问题中心」过滤问题，展开文件位置、原文证据、影响、建议与验收方法。接受/忽略/预期行为只改变处理记录，不改插件或 Skill。
5. 在「历史与恢复」切换扫描并导出 Markdown/JSON 报告。导出会替换本地路径并过滤常见凭据；分享前仍需人工检查。

关闭面板不停止扫描；使用「停止」取消。只在运行扫描时更新进度，不在后台持续高频扫描。

## 支持边界

- 当前 profile 的插件运行清单来自宿主正式管理器。其他 profile、已登记工作区、用户目录、配置中的自定义 Skill 根与插件携带的 Skill 采用静态发现。
- 不会为了清点调用未知 Skill provider，因此不能穷尽其运行时条目。Skill 实际获胜、当前会话读入/调用状态和未读取的动态配置明确保留为未知。
- 同名、重复内容和功能相似分别解释；正常作用域覆盖不直接判故障；语义相似不触发删除、合并或自动停用。
- 规则只对它持有的证据负责；静态扫描不是恶意软件安全认证，也不能证明“扫描无问题 = 所有功能正常”。
- 诊断页只提供静态候选和验证计划。动态复现、付费 AI 深度分析、自动试修、启停/升级和一键回退尚未开放。
- 本机缺少可靠 OS 沙箱，不执行陌生包的安装脚本、hooks、自测、MCP server 或迁移。

## 安装

这是 Cordis/Harness bundle，不是 DSH Go 原生插件包。在插件页添加本目录或打包得到的 tgz，也可由 agent 使用正式 plugin_manager 安装。

重新安装到其他主机时：解压源码包，执行 `npm ci --ignore-scripts`，在 DSH 插件管理器里添加解压后的绝对目录。运行需要 Node 22 或更高版本。仓库没有 install/prepare/postinstall 脚本。

## 代理与命令

工具 `plugin_clinic` 和面板使用同一个宿主操作接口。

- `start` 返回任务 ID；`status` 查询进度；`cancel` 请求停止。
- `history` 列历史；`report` 读覆盖概要；`objects` / `issues` 分页；`issue` 按 ID 读证据。
- `disposition` 记录 open / accepted / ignored / expected；记录绑定规则版本、作用域及对象指纹，内容变化后重新打开。
- `export` 返回脱敏 Markdown 或 JSON 文本，不接受任意输出路径，不自动上传。
- `diagnose` 给静态验证计划；`capabilities` 读取真实能力边界。

也可发送 `/clinic scan` 或 `/clinic status`。命令不会发起模型请求。

## 数据与配置

默认仅在 `$DSH_HOME/data/ai-plugin-clinic/<profile>/` 保存本插件报告、处理记录和任务状态。扫描会跳过内置识别的凭据路径，包括 `.env`、`.credentials`、`.npmrc`、`.netrc`、`.pypirc`、Docker auth config、AWS credentials，以及常见默认名 `id_rsa`、`id_ed25519`、`id_ecdsa`、`id_dsa`。自定义名称的凭据文件无法仅凭路径识别。`extraConfigFiles` 会读取你明确登记的普通文本设置文件，请勿将凭据文件加入其中。扫描不会修改原始插件/Skill，也不会覆写其他插件数据。历史报告包含定位问题所需的本地路径，只有导出版本会做路径别名。

包内 patch 的 config 可指定：

- `extraSkillRoots`：用户明确登记的绝对 Skill 根列表。
- `workspaceRoots`：额外的本地工作区绝对路径列表。
- `extraConfigFiles`：额外配置文件绝对路径列表。
- `stateDirectory`：本插件数据目录；不要设为其他应用的数据目录。

扫描始终列出实际检查的根。不存在的可选默认目录与不可读取的必要来源会分别记录。

卸载通过宿主插件管理器操作。本插件自有历史默认保留，便于交接；卸载不删除他人数据。动态候选配置、外部写入和通用数据库恢复不在本期功能内。

## 开发与验证

以下命令用于完整源码目录。插件安装版 tarball 不含测试夹具和 `scripts/` 检查脚本，保留构建器 `build.mjs`。

根目录模块是唯一源码。`runtime/visual/` 由 `build.mjs` 生成，修改运行逻辑后先运行 `npm run build`，不要手工改生成副本。

```sh
npm ci --ignore-scripts
npm run format
npm run build
npm run verify
npm pack --dry-run
```

`npm run verify` 会检查格式、所有项目 JavaScript 语法、运行副本与 npm 包清单，再运行完整测试。`npm pack` 的 `prepack` 会自动执行同一门禁。若构建检查报告 `runtime/visual/` 中有多余的旧 JavaScript 文件，确认它们是过期生成物后运行 `npm run build:clean`。离线环境缺少依赖时，先按 lockfile 恢复依赖。

测试通过临时夹具覆盖扫描、操作契约和 Cordis 注册入口。合成样本只能证明所测逻辑，不代表真实世界准确率。实际宿主页面显示、移动端视觉和 Windows/macOS 真机仍需分别验收。

模块职责与数据流见 [架构说明](docs/architecture.md)。核心术语见 [GLOSSARY.md](GLOSSARY.md)。

原创图标与代码采用 MIT。YAML、semver 为独立 MIT/ISC 依赖，Prettier 仅是开发依赖，相关许可证随安装保留。
