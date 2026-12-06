# DSH生态工程插件 0.1.0

四个模块、一份可安装Host bundle；针对插件验货、Agent Skill诊断、GitLab CE任务桥和大肥鱼角色包兼容检查。依据公开项目与当前Host接口实现；不以“检索未找到”宣称全网不存在同类实现。

## 安装与入口

要求 Node.js >=24、npm 和 DSH 0.2.2-rc.1。运行依赖以精确版本声明为 peerDependencies，开发测试另需 devDependencies；不复用旧项目的 node_modules。

推荐在目标 Harness 会话通过官方 `plugin_manager` 工具安装：`action=install_bundle`，`target` 为本包的绝对目录。此操作安装依赖、选择 bundle 并返回 `application` / `warnings`；只有 `application: applied` 且实际能力通过才可认定目标 Host 激活。`restart-required` 必须重启后核验。安装现有 bundle 的更新需要按回执重启，不以 npm 成功推断热加载。

保留旧 CLI 包注册辅助入口（不会自动选择/激活 bundle）：

    node install.mjs --help
    node install.mjs web

辅助脚本先保存目标 Profile 的 package.json、pnpm-lock.yaml 与 cordis.patch.yml，再执行 `npm pack --ignore-scripts` 和 `dsh plugin --profile web add <archive>`。DSH 此 CLI 将 add 转交 pnpm；其成功仅证明包依赖注册，后续仍需官方 bundle 管理工具选择/核验。参数仅接受单个 Profile 名，前导 `-` 被拒绝；`--help` / `-h` 无写入与安装副作用。不要将帮助/诊断测试指向实际 DSH_HOME。

通过 `plugin_manager action=list_bundles` 获取精确标识，再 `action=remove_bundle` 卸载。工具回执决定是否需重启；核验新会话不再暴露本包五个工具。CLI 仅注册依赖的场景可用 `dsh plugin --profile web remove local-dsh-ecosystem-engineering`，该命令只转交包管理器移除依赖，不代表 bundle 状态及运行中模块已经卸载。备份与操作者配置的 GitLab stateDir 不会随卸载自动删除；勿为卸载手工覆盖整个共享 Profile 补丁。

Host工具：
- ecosystem_skill_diagnostics：对照显式roots与当前Agent注册表；probeName验证加载，不执行Skill正文。
- ecosystem_package_inspect：仅在操作者配置的auditRoots内只读检查本地包，不执行第三方代码。
- ecosystem_character_audit：同样限定auditRoots；检查支持格式的manifest、实际素材、映射、路径与许可状态。
- ecosystem_extension_audit_report：把授权包静态验货与当前Agent的Skill诊断汇总成脱敏JSON/Markdown，详见下节。
- ecosystem_gitlab：status/list/runNext/retry；GitLab未配置时返回disabled。

角色与包审核按调用Agent的fs服务逐文件读取；不支持验证Host路径的远程provider明确拒绝。auditRoots是操作者额外设置的目录范围，默认空，不授予任意磁盘扫描权限。

## 聚合验货报告

在已安装本版本的 Host 调用 `ecosystem_extension_audit_report`：

```json
{"directory":"/absolute/plugin","skillRoot":"/absolute/skills","probeName":"example-skill"}
```

操作者需在本 bundle 配置 `auditRoots`，分别允许上述目录；默认空列表不授予扫描权限。只在确实要检查的最小目录上配置，不把整个 HOME 当作验收根。两个根还受当前调用 Agent filesystem 权限约束，Skill 子项及符号链接目标逐次验证 canonical containment。找不到 Agent 专属 preset registry 时返回不可用，不退到全局 registry 冒充当前 Agent。

返回 `{json, markdown}`：包清单/内容SHA256、文件数、生命周期脚本名称，以及当前 Agent 的 Skill 可见性、完整性和可选加载probe。路径、原始错误/警告和Skill正文不进入报告。包名及Skill名属于业务元数据，分享前仍需人工检查。工具本身不写文件；要交付文件时由调用者将已审阅的json/markdown保存到自己选择的路径。

`complete` 仅指有限检查范围内证据完整，不代表包安全、插件激活或Skill行为成功；warning、未知条目、截断或不完整快照保持partial。报告最多列100项Skill，超过明确标截断。清单诊断插件的manifest/lock交叉分析不在此汇总内，避免跨插件源码依赖。

复跑本地集成测试：

```sh
node --test host/audit-report.test.js host/extension-audit.test.js host/adapter.test.js
```

这些测试通过真实官方解析器与受控filesystem/registry完成逻辑验收；不等于已在生产Host、手机UI或真实模型上验收。包更新是否生效以官方管理工具的application回执和新工具实际调用为准。

## 独立CLI

    node cli.mjs inspect /absolute/plugin-directory
    node cli.mjs verify /absolute/plugin-directory --version=1.0.0 --allow-code --probe=health
    node cli.mjs character /absolute/character-directory

verify默认不执行。--allow-code显式允许第三方代码在当前用户权限下运行；独立临时目录、超时和进程组清理不是操作系统沙箱。生命周期脚本默认关闭；底层库的allowLifecycleScripts另需显式开启。不要把目录隔离称作恶意代码安全隔离。

## 模块行为与证据

### 插件验货

compatibility/index.js：inspectPackage、runCompatibility、runVerification。输入必须是明确本地路径或name@精确版本。记录清单和内容SHA-256、环境及inspection/installation/loading/functional/uninstallation阶段；没有功能探测则partial。成功导入JS模块不等于真实DSH插件挂载，不等于UI工作，也不等于供应链安全认证。证据schema在compatibility/evidence.schema.json。

### 运行时Skill诊断

使用当前安装的官方FileSystemSkillProvider解析，支持flat .md、YAML多行与合法别名目录；活动目录由当前Agent的preset Skill registry查询。保留完整性状态，区分model-visible/user-only/shadowed/not-in-view/absence-unknown/runtime-unknown。警告仅返回固定分类，避免YAML错误泄露正文。原始加载正文不返回。

### GitLab CE任务桥

通过认证的Note Hook中，只有允许项目、允许操作者且以前缀/dsh开头的新评论可入队；Issue与Merge Request均可。唯一事件ID持久去重、单owner锁、fsync和原子替换保存状态。重启将运行中或POST结果不明任务保留unknown；不会盲重跑或重发。容量与结果体积有上限。默认不监听、不运行、不向GitLab写回。

启用时在本bundle配置gitlab，字段以Host Config schema为准：enabled、url、cwd、stateDir、allowedProjectIds、allowedUserIds、commandPrefix、port、host、autoRun、allowOutbound。密钥只填环境变量名webhookSecretEnv/apiTokenEnv，默认DSH_GITLAB_WEBHOOK_SECRET/DSH_GITLAB_API_TOKEN，不把密钥值写进配置。监听默认127.0.0.1，外部GitLab需要操作者自己的TLS反向代理；本包不部署公网入口。

执行通过DSH Session Controller，固定sessionId和requestId。写回前验证精确游标下turn/end.reason.kind为completed及实际助手正文；中断/超时携带会话定位供核对。取消等待不等于停止已经运行的模型任务。真实远程GitLab、真实模型长期任务与操作者权限策略需在目标环境验收。

### 角色包兼容检查

支持格式与来源见characters/README.md。读取真实素材并验证PNG结构、manifest、帧引用、动作/情绪映射；Live2D静态结构通过不等于渲染器可加载。未知目标保持unknown。清单自报license不是图库/角色设计授权证明；许可未知始终保留，不能自动转换成可再分发。

## 测试与复跑

源码检出包含 npm 锁文件，在本目录执行：

    npm ci --ignore-scripts --no-audit --no-fund
    npm run verify

根目录 CI 可只执行以下独立验收命令；无需先在工作树安装依赖：

    npm --prefix plugins/cordis/local-dsh-ecosystem-engineering run test:install

`test:install` 复制不含 node_modules/evidence 的源码至仓库外临时目录，使用锁文件 `npm ci --ignore-scripts`，确认官方解析器依赖实际位于临时树内，运行完整测试，然后真正打包、在另一个 consumer 安装 tarball、导入四个公开模块、卸载并验证包已移除。它隔离 DSH_HOME 并去除 NODE_PATH/NODE_OPTIONS，不修改已安装 Profile，结束清理自己创建的临时目录。此过程需要 npm registry 可达或本机已有相应下载缓存；不执行依赖生命周期脚本。

npm tarball 按 npm 规则不包含 package-lock.json；源码使用 `npm ci`，只有 tarball 的开发验收使用 `npm install --ignore-scripts --no-audit --no-fund` 后 `npm test`。tarball 的正常消费者安装只需运行时 peer，完整测试需要 devDependencies。

verify.mjs 自动发现四个模块的 .test.js，保存 .artifacts/verification/tests.tap 与 verification.json；可用环境变量 ECOSYSTEM_VERIFY_OUTPUT 显式指定输出目录（隔离验收时默认位于临时复制树，结束一并清理）。.artifacts 由本包 .gitignore 排除。evidence 中既有 tests.tap / verification.json 是附带采集时间的历史证据，普通 npm test 不覆盖它们，不能将历史记录当作当前结果。覆盖官方解析器/真实 Cordis 注册卸载、本地 HTTP、真实子进程、取消、崩溃恢复和越界输入。安装器回归测试使用 npm/dsh 替身与临时 DSH_HOME；它证明参数/备份/转交行为，不能证明实际 Profile 激活。GitLab 测试只用本地协议夹具，不使用真实外部 GitLab 账号或真实模型任务。

## 目标版本和分发边界

Host接缝按本机DSH 0.2.2-rc.1源码核对；其它版本、Windows/macOS与手机UI须目标验证。包不含node_modules、Profile私有补丁、凭据、聊天历史、用户记忆或任务状态。测试与源码全部随包，校验和清单用于检查分发字节完整性，不是签名信任链。
