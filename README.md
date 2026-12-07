# DSH Local Extensions

我个人自制的所有关于dsh的插件以及skill。

用户制作的 DSH 插件与 Skills 源码候选，现准备作为公开 GitHub 源码仓库发布；本地候选尚未推送。权利人确认其有权授权的原创内容按 MIT 许可，允许商用、修改和分发；各包 LICENSE 与下表记录组件许可，第三方依赖、素材及明确排除的引用不因此重新授权。

## 从问题开始

第一次使用生态工程插件，请从[首次试装指南](docs/first-install.md)开始。它演示：为什么只声明 preset 时报告可能是 `partial`，以及怎样核对实际选中的 preset。

[工作流程指南](docs/workflows.md)覆盖安装前验货、Skill 不生效、升级与迁移、发布前检查，并标出何时应停止。

离线示例位于 `examples/audit-workflow/demo.mjs`；按其本地依赖说明运行，可生成合成报告。示例不读取个人 Skill 库，也不改动 Profile。

## 内容

- 21 个插件：13 个带 dshGo 原生清单（含 Scout 与网络内容审计手机版），8 个 Cordis-only bundle（含 Scout 与网络内容审计桌面版）；手机插件最低 App 版本为 1.0.19。
- 30 个有本地创作记录的 Skill。
- 改编、第三方或来源待核技能未纳入首发。

## 插件

| 插件 | 版本 | 类型 | 许可 |
| --- | --- | --- | --- |
| [@local/network-content-auditor](plugins/cordis/network-content-auditor) | 0.1.0 | Cordis | MIT |
| [local-network-content-auditor](plugins/native/local-network-content-auditor) | 0.1.0 | dsh-go native | MIT |
| [local-scout-ai-search](plugins/native/local-scout-ai-search) | 0.1.0 | dsh-go native | MIT |
| [@local/dafeiyu-market-governance](plugins/cordis/dafeiyu-market-governance) | 0.2.0 | Cordis | MIT |
| [@local/dsh-local-model-timeouts](plugins/cordis/dsh-local-model-timeouts) | 0.1.5 | Cordis | MIT |
| [@local/dsh-review-budget](plugins/cordis/dsh-review-budget) | 0.1.6 | Cordis | MIT |
| [@local/session-guard](plugins/cordis/session-guard) | 1.0.0 | Cordis | MIT |
| [local-dafeiyu-asset-rights](plugins/native/local-dafeiyu-asset-rights) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-dafeiyu-manifest-audit](plugins/native/local-dafeiyu-manifest-audit) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-dafeiyu-memory-interchange](plugins/native/local-dafeiyu-memory-interchange) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-dafeiyu-persona](plugins/native/local-dafeiyu-persona) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-dafeiyu-skill-lock](plugins/native/local-dafeiyu-skill-lock) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-dsh-ecosystem-engineering](plugins/cordis/local-dsh-ecosystem-engineering) | 0.1.0 | Cordis | MIT |
| [local-presend-redact](plugins/native/local-presend-redact) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-roundtable](plugins/native/local-roundtable) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-skill-bench](plugins/native/local-skill-bench) | 0.2.2 | dsh-go + Cordis | MIT |
| [local-skill-diagnostics](plugins/native/local-skill-diagnostics) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-team-board](plugins/native/local-team-board) | 0.1.0 | dsh-go + Cordis | MIT |
| [local-team-trigger](plugins/cordis/local-team-trigger) | 0.1.0 | Cordis | MIT |

## 扩展验货与 Skill 诊断报告

生态工程插件的 Host 工具 `ecosystem_extension_audit_report` 在操作者授权目录内串联包静态指纹、当前 Agent Skill 注册表对照与加载探测，返回脱敏 JSON/Markdown。它不会安装、执行待查插件或运行 Skill 正文。用法与配置见[生态工程插件说明](plugins/cordis/local-dsh-ecosystem-engineering/README.md)。

## Skills

将 skills 下需要的技能目录放到目标 DSH_HOME/skills 中，使用当前 Agent 的 Skill provider 发现。依赖其他 Skills、外部 CLI 或插件工具的条目需要在目标环境配套安装。

- [agent-architecture-design](skills/agent-architecture-design/SKILL.md)
- [agent-browser](skills/agent-browser/SKILL.md)
- [agent-implementation-guide](skills/agent-implementation-guide/SKILL.md)
- [agent-memory-design](skills/agent-memory-design/SKILL.md)
- [customer-support-agent-blueprint](skills/customer-support-agent-blueprint/SKILL.md)
- [dafeiyu-asset-rights-audit](skills/dafeiyu-asset-rights-audit/SKILL.md)
- [docker-ci-deploy](skills/docker-ci-deploy/SKILL.md)
- [dsh-agent-boost](skills/dsh-agent-boost/SKILL.md)
- [dsh-claim-citation-verification](skills/dsh-claim-citation-verification/SKILL.md)
- [dsh-context-stewardship](skills/dsh-context-stewardship/SKILL.md)
- [dsh-evidence-research](skills/dsh-evidence-research/SKILL.md)
- [dsh-feedback-analysis](skills/dsh-feedback-analysis/SKILL.md)
- [dsh-host-gap-workarounds](skills/dsh-host-gap-workarounds/SKILL.md)
- [dsh-local-model-timeouts](skills/dsh-local-model-timeouts/SKILL.md)
- [dsh-long-session-handoff](skills/dsh-long-session-handoff/SKILL.md)
- [dsh-memory-interchange](skills/dsh-memory-interchange/SKILL.md)
- [dsh-org-policy-audit](skills/dsh-org-policy-audit/SKILL.md)
- [dsh-persistent-host-async](skills/dsh-persistent-host-async/SKILL.md)
- [dsh-plugin-upgrade-preflight](skills/dsh-plugin-upgrade-preflight/SKILL.md)
- [dsh-pre-change-recovery](skills/dsh-pre-change-recovery/SKILL.md)
- [dsh-tool-orchestration](skills/dsh-tool-orchestration/SKILL.md)
- [find-skills](skills/find-skills/SKILL.md)
- [flutter-mobile-debugging](skills/flutter-mobile-debugging/SKILL.md)
- [magpie-desktop-guide](skills/magpie-desktop-guide/SKILL.md)
- [mcp-builder](skills/mcp-builder/SKILL.md)
- [multi-agent-system-design](skills/multi-agent-system-design/SKILL.md)
- [prd-and-user-stories](skills/prd-and-user-stories/SKILL.md)
- [remotion-video-pipeline](skills/remotion-video-pipeline/SKILL.md)
- [skill-security-audit](skills/skill-security-audit/SKILL.md)
- [sqlite-orm-migrations](skills/sqlite-orm-migrations/SKILL.md)

## 安装与验证

本目录是公开源码快照，不含统一根级开发 runner。请进入需要使用的插件目录，按其 README 执行依赖安装与验证。带测试的模块提供 `test`、`test:unit` 与 `verify`。原生 kit 检查使用显式 `test:contract` / `check:contract`；适用模块提供 `verify:contract`，并需要另行取得可信兼容的 dsh-go-plugin kit。缺 kit 时契约命令会失败，不用模拟结果替代。真实手机 UI、模型、GitLab 及其他 DSH 版本仍需分别验收。

生态工程插件版本为 0.1.0，Node >=24，DSH peer/engine 为 0.2.2-rc.1。其 `test:install` 会在临时目录验收安装、打包、消费者导入和卸载；具体前提见[生态工程插件说明](plugins/cordis/local-dsh-ecosystem-engineering/README.md)。

## 许可

根目录 MIT LICENSE 适用于版权人有权授权的原创内容。逐文件范围见 [LICENSE-SCOPE.json](LICENSE-SCOPE.json)：清单核对了17个带包级 MIT LICENSE 的插件包，以及30份经权利人确认可授权的原创 Skill 正文。此范围声明不覆盖独立第三方代码、依赖、素材或其它权利人拥有的表达；第三方通知只说明其中明确列出的材料，所有内容仍以各自许可证为准。

5个来源权利未核实的 Skill 附件与6个旧 SVG 未纳入候选；新候选图标的许可只适用于本次替换图形。`package.json` 中的 `private: true` 是 npm 发布保护标记，不决定 GitHub 仓库可见性，也不授权 npm 发布。`PUBLIC-MANIFEST-CHANGES.json` 记录 manifest 处理，`FILES.json` 记录候选字节完整性。候选尚未推送至 GitHub。
