---
name: dsh-plugin-upgrade-preflight
description: "选择 DSH 插件或具体升级版本前使用，复用大肥鱼市场管家 inspect、兼容性与版本清单流程。"
---

# DSH 插件升级预检

## 范围

复用 Profile 中已有的 @local/dafeiyu-market-governance 市场管家。已核对的 Web Profile 安装版本为 0.2.0。市场管家调用 DSH Host pluginManager.inspect，核对索引包名、精确版本、bundle 声明和 DSH 兼容字段，再把用户选择交给 Plugins 页的原生安装流程。本 Skill 负责规范调用和结果复核，不实现第二套插件检查器。

插件索引由用户配置。本项目不维护官方索引，也不把来源自报标签当安全认证。DSH 可选 @deepseek-ai/dsh-experimental-plugin-market-bundle 提供用户配置索引的 Host 服务，目标 Host 与当前 Profile 是否启用需现场核验。

## 步骤

1. 确认目标 Host 和 Profile。检查 Plugins 页是否有“市场管家”标签，或读取该 Profile 的包清单确认 @local/dafeiyu-market-governance 版本至少为 0.2.0。包在磁盘上不等于已启用，也不代表当前 Agent 已获 Remote 授权。
2. 打开市场管家，记录实际配置的索引来源。只使用用户提供或用户明确选定的来源。没有可用来源时，说明用户可通过 Plugins 页添加自己选择的 index URL，然后等来源出现在配置列表再继续。
3. 选中插件条目和一个明确版本，记录索引 URL、条目名称、版本号、安装来源、精确 install.spec、可选 registry 和 compatibility.compatible。把 install-verified、risk-low 等字段视为来源自述。
4. 对精确 spec 调用市场管家的 Host inspect 流程。核对 inspection.status 为 accepted，inspection.name 与条目名相同，inspection.version 与选择版本相同，inspection.bundle 为 true，并确认 version.compatibility.compatible 明确为 true。缺字段记为未知，错配或明确不兼容记为阻断。
5. 对版本清单做一致性检查。确认 index 中的 package name、精确版本、source 与 install spec 对齐。不要用 latest 或范围版本替代已审查的精确版本。保留市场管家的 ready、blocked 或 unknown 结论与原始理由。
6. 如任务包含实际更新，先运行 dsh-pre-change-recovery 并记录当前 Profile 清单和版本。只有用户要求继续安装时，使用 Plugins 页给出的原生安装确认与进度流程。不要手工改 Profile manifest 或调用第二个安装器。
7. 安装后重新读取 pluginManager.listBundles() 或市场管家的已安装状态。核对目标 Profile、包名、实际版本和激活状态。把核验结果与预检时的精确版本清单一起保存。

## 完成检查

报告含 Host/Profile、市场管家版本、索引来源、精确 package/version/install spec、Host inspect 结果、兼容性结果、未知项和安装后实际版本。索引来源明确标为用户配置或尚未验证。

## 边界

市场管家的 inspect 检查注册表元数据、包名、版本、bundle 声明和 DSH 兼容字段，不下载或审计源代码。来源标签不构成信任证明。安装后的插件代码在 Host 进程内运行。插件市场没有由此 Skill 或本项目维护的官方索引。DSH Plugin Manager 不提供面向任意旧版本的原子回滚 Remote，升级清单也不是 Profile 备份。
