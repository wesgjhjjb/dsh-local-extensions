# 首次试装：拿到第一份扩展验货报告

本指南试装 **`local-dsh-ecosystem-engineering@0.1.0`**。它是运行在 DSH Host（引擎）里的 Cordis bundle，不是手机原生界面插件。要验的是：**一个新会话能否调用 `ecosystem_extension_audit_report`，对同一份样例包和 Skill 返回报告**。

| 入口 | 已验证到哪一步 |
| --- | --- |
| 无界面命令行（headless） | 在 DSH `0.2.2-rc.1` 下，从发布源码快照打包、装进空目录；临时 Profile 加载已安装的 Host 入口，真实 Session、Agent 和工具执行器完成调用。仅模型端是本机回环固定应答，不使用真实模型或密钥。 |
| 手机 dsh-go / Web GUI | **未验收。** 没有用新用户的界面走完安装、选 preset、取报告和卸载。在手机上的 Linux 终端跑通 headless，仍是命令行证据。 |

## 一、Headless：用两个新会话做对照

### 1. 取得精确的包，装进空目录

在含本指南、[对照脚本](../examples/headless-first-run/compare.py)和[样例](../examples/audit-workflow/fixture/)的仓库根目录打开 Bash。准备 Node.js 24、npm 7 或以上、Python 3.9 或以上，以及 PATH 中的 `node`、`dsh`；`dsh --version` 应为 `0.2.2-rc.1`。首次下载运行依赖需可访问受信的 npm registry 或有相应缓存。不要执行 `npm install -g`，也不需要安装整个仓库。

以下命令在**同一个终端**中执行，任一步报错就停。先建本次专用目录：

```sh
umask 077
LAB=$(mktemp -d)
CONSUMER="$LAB/consumer"
mkdir "$CONSUMER"
printf '{"name":"first-install-consumer","version":"1.0.0","private":true}\n' > "$CONSUMER/package.json"
```

有可信来源、已核对版本和校验值的 `.tgz`，直接令 `TGZ` 指向其绝对路径；没有归档，则用已核对的源码提交打包。下面从 Git 对象取包，不会打入工作树的改动或旧依赖。记录命令显示的提交，确认与打算试装的来源相符再继续：

```sh
REV=$(git rev-parse HEAD)
printf '本次源码提交：%s\n' "$REV"
SRC=plugins/cordis/local-dsh-ecosystem-engineering
git archive -o "$LAB/source.tar" "$REV" "$SRC"
tar -xf "$LAB/source.tar" -C "$LAB"
npm pack "$LAB/$SRC" --pack-destination "$LAB" --ignore-scripts
TGZ="$LAB/local-dsh-ecosystem-engineering-0.1.0.tgz"
sha256sum "$TGZ"
```

上次试装归档的 SHA-256 为 `80ce71989b06e0865f4b7830f76e5dce0e26b784da7529efecd0ba6279a93120`，只标识当次归档，不是签名。即使版本号相同，也不要把不同字节当作同一个包。

```sh
npm --prefix "$CONSUMER" install --package-lock --ignore-scripts --no-audit --no-fund "$TGZ"
npm --prefix "$CONSUMER" ls --depth=0 local-dsh-ecosystem-engineering
PKG="$CONSUMER/node_modules/local-dsh-ecosystem-engineering"
```

应列出 `local-dsh-ecosystem-engineering@0.1.0`。保留消费者的 `package-lock.json`；后面传入 **`$PKG`（已安装的包目录）**，不是归档、源码目录、链接目录或消费者根。现在只证明 npm 安装，不证明 Host 已加载。

### 2. 临时挂载，比较“声明 preset”和“为会话选择 preset”

仍在仓库根目录运行。命令形式为 `python3 examples/headless-first-run/compare.py --installed-package <包目录>`；用上一步的变量可直接执行：

```sh
python3 examples/headless-first-run/compare.py --installed-package "$PKG"
```

[脚本](../examples/headless-first-run/compare.py)负责创建临时 `HOME`、`DSH_HOME`、工作目录和 headless Profile，并通过临时补丁加载 `$PKG/host/index.js`。无需更改日常 Profile。两组都声明 `audit` preset，里面提供工作目录服务、Skill 注册表和只读样例 Skill 的文件 provider；只把样例的 `package` 与 `skills` 两个目录放进 `auditRoots`，不读个人 Skill 库，不启用 GitLab。

| 观察点 | A：只声明 `audit` | B：为新会话的 Agent 选择 `audit` |
| --- | --- | --- |
| 实际动作 | preset 存在，未显式选择 | Agent 创建时执行 `await ctx.agentPresets.select(agent, 'audit')` |
| 包检查 `packageInspection.status` | `passed` | `passed` |
| 当前 Agent 的 Skill 视图 | `unavailable`，没有 probe | `calling-agent`；`audit-fixture-skill` 为 `user-only`，probe 为 `loadable` |
| 总状态 | **`partial`（预期对照）** | **`complete`** |

`audit` 是本例定义的 preset，不是安装包自带的通用按钮。**Profile 决定引擎挂载什么；preset 决定这个 Session 的 Agent 实际取得什么服务。** 看到 preset 名称、设为候选默认值，或看到工具列在清单中，都不等于这个 Agent 选中了它。B 不是靠放宽权限变成 `complete`。

### 3. 去哪里看报告

要立即拿到两组报告全文，可从仓库根目录复跑下方命令。`$LAB/reports` 必须尚不存在；两组都验收通过后，脚本才新建目录并保存 `A.json`、`A.md`、`B.json`、`B.md`。不传此选项时不会保存报告。

```sh
python3 examples/headless-first-run/compare.py --installed-package "$PKG" --report-dir "$LAB/reports"
```

对照命令的终端输出是两次调用的**精简结果**：两组的 `packageSha256` 应相同，各有 `requests: 2`、`toolCalls: 1`、`exit: 0`，最后为 `loopbackClosed: true`。脚本核对的是 CLI 工具结果与回环收到的完整对象，不是模型生成的摘要。实际工具返回 `{json, markdown}`：两者是同一份报告。要在自己的测试会话取得全文，保持 B 的挂载与 preset 选择，从该会话调用 `ecosystem_extension_audit_report`。将下列两个路径替换成这个**引擎可读、已在 `auditRoots` 精确列出**的绝对路径：

```json
{
  "directory": "/替换为样例绝对路径/fixture/package",
  "skillRoot": "/替换为样例绝对路径/fixture/skills",
  "probeName": "audit-fixture-skill"
}
```

从**工具结果**取 `json` 或 `markdown`，不要用助手转述代替。工具不自动写报告文件。样例中被检查的是 `audit-fixture-plugin@1.0.0`（2 个文件），不是刚安装的审计工具本身。`user-only` + `loadable` 表示可由用户点名加载，不代表模型可自动选它，更不代表执行过正文。`complete` 不是包安全或实际功能通过的认证。报告可能保留包名、Skill 名；对外分享前只保留需要的脱敏字段。

## 二、手机：独立试装（待真机验证）

以下是验收步骤，不是已验证的按钮导航。需要**可单独丢弃的测试引擎或临时 Profile**。先确认手机连接的是哪个 Host：手机文件路径不一定是远程 Host 的路径。若只能操作日常 Profile、不能确认当前 Session 的 preset，或当前客户端没有相应入口，记录卡点即停，不猜按钮，不扩大授权。

1. **拿包和准备样例。** 在测试引擎一侧核对包名、精确版本、来源、校验值及 DSH 版本；将两个样例目录放在引擎可读的独立位置。沿用上面的干净消费者安装方式验证依赖。留存试装前的 bundle 清单和配置基线。不要把 Cordis 包复制进手机原生插件目录。
2. **只在测试 Profile 激活。** 在已获准管理该 Profile 的 Host 中，按[包的安装说明](../plugins/cordis/local-dsh-ecosystem-engineering/README.md)用 `plugin_manager` 的 `install_bundle`，`target` 指向核对过的本地包绝对目录。核对 `application`、`warnings`、`nextStep`；若 `restart-required`，只重启测试引擎并重新核对。依赖已注册、包管理器退出成功都不等于激活。若需未批准的安装脚本、版本豁免或扩大权限，停止。
3. **给新 Session 选 preset。** 在测试配置中只授权上述两个 `auditRoots`；让测试 preset 提供工作目录、Skill 注册表，并把 Skill 文件 provider 的发现根限定为样例的 `fixture/skills`。新建会话，**实际为该会话选用这个 preset**，记下选中的 ID。若无法选中，不能拿已声明的配置或另一个会话的结果代替。
4. **拿到并核对报告。** 在手机上的这个新会话发起上节的工具调用，核对工具名、工具结果中包名及 `skillRuntime.view`、probe、总状态；能读到哪一种表示（JSON、Markdown）就记哪一种。没有展示工具回执，记「GUI 取报告未验证」，不要改用终端输出给 GUI 记通过。
5. **退出和复查。** 按第四节卸载，在新会话确认工具已消失；确认原来的 Profile 未变。缺一段就记录最后成功的步骤。

**独立手机试装记录**（每台设备单独填写；默认未验证，不填私有路径、会话正文、令牌或设备唯一标识）：

| 段 | 实测填写 |
| --- | --- |
| 环境与来源 | 日期、App / DSH 版本、本机或远程引擎、测试 Profile 别名、包版本与校验值 |
| 安装与激活 | 安装结果、`application`、是否需重启、重启后能否调用工具 |
| 会话选择 | 声明的 preset ID、新 Session 实际选中的 ID、选择是否可确认 |
| 报告 | 包状态、`view`、`diskComplete` / `runtimeComplete`、条目和 probe、总状态、手机实际可见的表示 |
| 退出 | 移除回执、新会话是否还暴露工具、原 Profile 是否改变、未验步骤或阻塞原因 |

## 三、`partial`：按缺失的那段查

先看有没有真正的工具结果，再分开看 `json.packageInspection` 与 `json.skillRuntime`。`partial` 不是“安装失败”的同义词。

| 在哪里断 | 如何核对；核对不过在哪里停 |
| --- | --- |
| 工具不存在，或只有 npm 安装成功 | 对照包版本、Host、Profile、激活或重启回执；换**同一测试 Profile 的新会话**查工具。没收到工具结果时不填写 `partial`。 |
| 包为 `unavailable` / `failed` / `unknown` | 查 `directory` 是否指向样例包、有可读清单、可映射到真实本地路径；只核对该精确目录是否在 `auditRoots` 且 Agent 可读。拒绝、越界符号链接或警告不是通过。两段都不可用时总状态可能为 `unavailable`。 |
| 包 `passed`，Skill `unavailable` | 本例 A 就是这样。先查当前 Session 是否选了 preset，是否同时有工作目录与 Skill 注册表；再查 `skillRoot` 是 **Skill 的父目录**、provider 选了此根、路径可映射且可读。不同原因可产生同一表象，不从 `partial` 单独推断缺哪个服务。 |
| 已有 `calling-agent`，但快照不全 | 查 `diskComplete`、`runtimeComplete`、`warningCount`、`truncated`。在只含该样例的根重跑，对照 Skill 清单格式、名称及同名覆盖；报告最多列 100 个条目。`absence-unknown` 不能判为不存在。 |
| `probe` 非 `loadable` | 核对精确的 `probeName`、当前会话的可见性及同名来源。`not-loadable` 可以是已查明的否定结果；`load-failed` 或 `unknown` 则保留未确认。不要为获得绿色状态运行 Skill 正文。 |

## 四、卸载与回滚

**Headless：**对照脚本退出后清理自己创建的临时环境，消费者目录另算。要验证 npm 卸载，只对第一步创建的消费者运行；先确认路径仍是本次的临时目录：

```sh
printf '本次临时目录：%s\n消费者：%s\n' "$LAB" "$CONSUMER"
```

```sh
npm --prefix "${CONSUMER:?}" uninstall --ignore-scripts --no-audit --no-fund local-dsh-ecosystem-engineering
test ! -e "${CONSUMER:?}/node_modules/local-dsh-ecosystem-engineering" && printf '消费者已移除该包\n'
```

是否保留归档和检查结果由你决定，只清理本次创建且已核对的目录。无需重置日常 DSH，也不要删除共享缓存。

**手机或其他持久测试 Host：**先在原测试 Profile 使用 `list_bundles` 核对包标识，再对该标识 `remove_bundle`，按回执处理重启。在新会话确认本包工具不再暴露。若曾单独添加测试 preset 或授权根，只撤销本次新增项；已有同名包则按试装前记录恢复原精确版本和对应配置，重新验证。卸载包不等于删除用户数据；保留原配置备份和 GitLab 状态目录，不用整份旧补丁覆盖共享 Profile。
