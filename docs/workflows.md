# 按问题选工作流

本指南基于已打包的公开源码快照。安装前请阅读根目录 [README](../README.md) 与具体插件 README；逐文件快照清单见 [FILES.json](../FILES.json)。依赖就绪后，运行[离线示例](../examples/audit-workflow/demo.mjs)可看合成包和测试 Agent 的 JSON 报告；加 `--markdown` 看文字版。不读取生产 Profile，不安装待查包。

```sh
node examples/audit-workflow/demo.mjs
```

## 1. 安装前验货：这个精确版本能装吗？

1. 按[升级预检](../skills/dsh-plugin-upgrade-preflight/SKILL.md)固定来源、包名、精确版本和目标 Host。比对实际包名、版本、bundle 声明和兼容结果，不用 `latest` 替代已审版本。
2. 对本地包，在已授权根内用[生态工程插件](../plugins/cordis/local-dsh-ecosystem-engineering/README.md)的 `ecosystem_package_inspect` 比对指纹、查生命周期脚本。页首示例中的 `audit-fixture-plugin@1.0.0` 有 2 个文件；`passed` 只表示静态检查通过。
3. 已有安装授权时，查看安装回执、核对目标 Host 的实际版本，再调用一项预期功能。`restart-required` 时重启后再验。

**停止条件：**来源或版本错配、兼容未知、脚本未经审查或目录被拒，停在预检；不试装、不扩大扫描根。

## 2. Skill 不生效：没被发现，还是不能自动调用？

1. 在出问题的 Agent 中调用[运行时诊断](../plugins/cordis/local-dsh-ecosystem-engineering/README.md)：`ecosystem_skill_diagnostics` 的 `roots` 填 Skill 父目录，`probeName` 填技能名。先查快照完整性与可见性，再查加载结果。
2. 复跑页首示例：`audit-fixture-skill` 同时为 `user-only` 和 `loadable`，说明用户可点名加载，但模型不会自动选择它；若为 `shadowed`，先查同名条目的实际来源。
3. 能加载却办不了事，核对正文所需的工具、CLI 和权限，在同一 Agent 做无副作用的最小调用。例如升级预检能加载但市场管家入口缺失，应记为依赖缺失，依赖可用后复跑同一案例。

**停止条件：**快照不完整或 registry 不可用，记「当前 Agent 可见性未知」；仅有 `loadable`，不报「已调用」或「行为通过」。

## 3. 升级与迁移：换版本会覆盖什么？

1. 按[变更前恢复](../skills/dsh-pre-change-recovery/SKILL.md)记录原版本、锁文件、待迁数据数量、哈希和恢复位置。对照新版本清单与目标字段，列出会丢失、改名或冲突的项。
2. 以记忆迁移为例，用[迁移计划插件](../plugins/native/local-dafeiyu-memory-interchange/README.md)盘点导出副本，按[迁移 Skill](../skills/dsh-memory-interchange/SKILL.md)指定映射，只做 dry-run。同 ID 不同正文需审阅冲突；不同 ID 相同正文只是重复候选。复跑：`node --test plugins/native/local-dafeiyu-memory-interchange/tests/inventory-core.test.js`。
3. 只有获准实际迁移且冲突已审阅，才写独立输出目录。重新解析，对照条数、来源 ID、内容哈希和回滚清单；插件升级还要核对实际激活版本。

**停止条件：**无可恢复基线、冲突未解释、回读少一条或源哈希改变，停止替换；保留源数据，不把 dry-run 当作已迁移。

## 4. 发布前检查：哪些字节可以离开本机？

1. 固定目标仓库、可见性、分支、提交 SHA 和允许附件。对照根目录 [README](../README.md)、[插件清单](../README.md#插件) 与 [FILES.json](../FILES.json) 检查组件许可和实际分发字节：代码许可不代替图片或第三方材料授权。使用来源仓库的可信秘密扫描流程检查快照、待推历史和附件；当前快照无命中不证明历史无凭据。
2. 在完整开发检出运行根 `npm run verify`，并按各插件 README 运行包级 verify；原生插件的 kit 契约单独执行。候选快照不含根开发 runner，包级命令只用于各自完整模块目录；检查 FILES.json 是否混入私人配置或未批准素材。静态清单检查不是发布，也不代替测试。
3. 得到本地检查清单即停。只有已有明确发布授权且实际执行后，才只读核对远端分支与预期 SHA，并单列 CI 状态。例如 SHA 相同但 CI 尚未结束，记「提交已到达，CI 待定」。

**停止条件：**公开再分发许可未知、疑似真凭据、历史未查、测试失败或包内有未批准文件，不发布。远端写入结果不明时先只读核对，不重复发送。
