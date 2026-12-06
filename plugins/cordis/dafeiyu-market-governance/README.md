# 大肥鱼市场管家

包名 `@local/dafeiyu-market-governance`，版本 0.1.0，面向 DSH Web/Cordis Host 0.2.2-rc.1。

在 DSH 的「插件」页增加「市场管家」标签，处理四类问题：

- **插件索引**：查看已配置的插件索引，按分类和关键词浏览。可在你逐项确认后追加三个社区索引源（dshopen、dsh.so 榜单、Awesome DSH Plugin 精选目录）。
- **安装前预检**：对选中的 npm 版本调用 DSH Host 的 `pluginManager.inspect`，核对包名、版本、bundle 声明和 DSH 兼容字段。通过后仍需你确认，然后交给「插件」页原生安装对话框。
- **已安装治理**：列出 Profile 中的 bundle 与插件行，报告可验证的精确重复（相同 rowId 或 moduleName），查看可更新版本。更新前需二次确认，并可导出安装清单用于审计。
- **本地 Skill 审阅**：在浏览器内静态分析你选中的已解压 Skill 目录。不执行内容，不上传，不发起网络请求。

## 能力边界

- 索引里的 `install-verified`、`risk-low` 等标签是来源自报，不是本机验证，也不是安全认证。
- 预检只核对 registry 返回的包名、版本、bundle 声明和兼容字段，不下载、不审计源码。
- 安装后的插件代码在 DSH Host 进程内运行。本插件没有 OS 沙箱、代码签名或隔离安装。
- 更新依赖 Host 的失败恢复逻辑，本插件不提供任意旧版本的原子回滚。导出的清单只用于审计和重装参考，不是 Profile 备份。
- 自定义索引服务需要可选 bundle `@deepseek-ai/dsh-experimental-plugin-market-bundle`。未启用时，标签页只提示启用方法。
- 以下能力需要 DSH 宿主提供扩展点，本插件无法补齐：发送前正文 hook、系统级全局快捷键、新会话拦截、subagent 创建前选模、准确的插件级 Token 计量。

## 构建与验证

```sh
npm install --ignore-scripts
npm run verify
npm pack --dry-run
```

`client.js` 由 `build.mjs` 从 `client-source.js` 和纯逻辑模块生成，请勿手工修改；修改源码后运行 `npm run build`。`npm run verify` 会检查产物与源码一致，并运行全部测试。

## 安装

1. 在本目录执行 `npm pack`，得到 `dafeiyu-market-governance-0.1.0.tgz`。
2. 安装到 Web profile：`dsh plugin --profile web add <tgz 的绝对路径>`。
3. 在「插件」页的已安装列表中启用 `@local/dafeiyu-market-governance`。若页面提示需要重启，请重启 DSH Web 后刷新。

## 使用

在「插件」页打开「市场管家」，共五个分区：

- **总览**：已配置的来源数、已安装 bundle 数、Host 插件行数、可验证的精确冲突数，以及能力边界。
- **插件市场**：选择来源，搜索与分类过滤，查看分类计数和已读样本中的跨来源同名包，运行预检，确认后打开安装对话框。也可在确认后追加推荐索引源。
- **已安装**：冲突列表、bundle 清单、版本查询、更新（需确认）、导出安装清单。
- **Skill 审阅**：选择已解压的 Skill 目录。上限为 500 个文件、单文件 512 KiB、总文本 16 MiB。`node_modules` 与 `.git` 不纳入。
- **宿主缺口**：列出 DSH 当前未开放、本插件无法补齐的能力。

## 已知限制与未验证项

- 界面未在真实 DSH Web 中做端到端点击验证。仓库内测试只覆盖纯逻辑、产物结构、Remote 方法名和渲染冒烟。
- Skill 审阅的脱敏只覆盖常见的 Bearer、API key、GitHub token 与赋值形式，不是完整的密钥识别。
- 同名包提示只覆盖已加载的索引页，不代表全索引的重复统计。
