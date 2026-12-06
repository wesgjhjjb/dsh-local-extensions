# Skill 锁文件（local-dafeiyu-skill-lock）

dsh-go 手机原生插件。给输入框加一个「Skill 锁」胶囊，给对话详情页/全部功能加一个「Skill 锁文件」面板，用来**只读**盘点本机 Skill：读 `SKILL.md` frontmatter、文件列表与体积，算内容摘要，和基线比较，标出漂移、同名冲突和来源未知。

不执行任何 Skill 内容，不联网，不写 Skill 目录。

## 装在哪、怎么装

```sh
# 先从唯一开发源同步到 Host 持久插件目录，再安装该目录
SRC=/root/workspace/dafeiyu-solutions/native-plugins/local-dafeiyu-skill-lock
DST=/root/.dsh/dsh-go/plugins/local-dafeiyu-skill-lock
mkdir -p "$DST"
cp -r "$SRC/". "$DST/"
dsh plugin --profile web add "$DST"
```

装的是指向该目录的链接，目录不能删。清单（`package.json`）改动会自动重读；`lib/` 改动要在 App 的「引擎」页重启引擎才生效。

## 能看到什么

面板顶部五个数：Skill 数、同名冲突、来源未知、缺 frontmatter、基线状态。下面按 Skill 列出「版本 · license · 摘要前 10 位 · 同名 ×N · 缺失字段」，再往下是相对基线的漂移（新增 / 变化 / 消失）。

| 按钮 | 做什么 |
|---|---|
| 扫描默认目录 | 读 `$DSH_HOME/skills`（或 `DSH_SKILL_LOCK_ROOTS` 指定的目录），重算摘要。点按下**立即**返回 pending，扫描在后台跑完再用 toast + patch 报结果；期间可取消 |
| 保存为基线 | 把当前扫描结果写成基线 `skill-lock.json` |
| 校验锁文件 | 检查锁文件结构，并重新对比基线 |
| 导出 | 生成可复查的 JSON（写文件 + 复制）；太长时复制摘要 |
| 导入 SKILL.md | 只在 App 协商了 `files` 能力时出现；`package.json` 已声明 `capabilities: ["files"]`，点按带 `userGesture`，回调 action 是 `skill-lock-import` |

胶囊「Skill 锁」：**只打开面板，不扫描**——开面板永远是瞬时动作。重活只有在面板里点「扫描默认目录」才发生。

### 为什么扫描走延后结果

本机 `$DSH_HOME/skills` 实测 115 个 Skill、全量扫描 3.1 秒，已经超过即时点按的 3 秒窗口。所以：

- 胶囊 handler 只返回 `{open:'panel:skill-lock'}`，不碰文件系统。
- 面板 Scan 立即返回 `{pending:{label,timeoutMs:45000}, result: async signal => …}`；结算时只返回 `patch`（汇总数字）和 `toast`，**绝不 open**（延后结果不允许 open）。
- `scanRoots` / `scanSkill` 接受 `AbortSignal`，在每个目录和每个文件边界检查；取消时抛 `ScanAborted`，面板保留上一次成功的快照并提示「扫描已取消」。

## 锁文件长什么样

写到 `$DSH_HOME/dsh-go/plugin-data/local-dafeiyu-skill-lock/skill-lock.json`：

```json
{
  "kind": "dafeiyu-skill-lock",
  "schemaVersion": 1,
  "generatedAt": "2026-12-03T02:00:00.000Z",
  "roots": ["/root/.dsh/skills"],
  "entryCount": 1,
  "entries": [{
    "id": "demo-skill",
    "name": "demo-skill",
    "source": { "kind": "local-directory", "location": "/root/.dsh/skills/demo" },
    "version": "1.2.3",
    "license": "MIT",
    "licenseFile": "LICENSE",
    "compatibility": { "manifest": "frontmatter", "fields": ["description", "license", "name", "version"], "missing": [], "reason": null },
    "hash": { "algorithm": "sha256-manifest-v2", "value": "<64 hex>", "fileCount": 2, "bytes": 1234 },
    "conflict": null
  }]
}
```

- `hash` 是对「排序后的 (相对路径, 字节数, 单文件 SHA-256) 清单」做 sha256（`sha256-manifest-v2`），所以**与目录遍历顺序无关**，且**同长度改内容也会变**。单文件摘要缺失（超限文件）时记 `-`，`hash.digestedFiles` 会小于 `fileCount`，能看出覆盖是否完整。
- pending patch 会把扫描后的 summary、rows、drift、skipped 和状态文字推给 panel data feed，视图绑定读取同一份快照。该路径由 kit 测试宿主验证，真实 App 端刷新未做真机验收。
- 本机测试中默认根扫描 115 个 Skill 约 3.1 秒（不同文件缓存下测得约 1.6–3.2 秒），因此胶囊只打开面板，重扫走 45 秒 pending 并响应取消。
- 从文件选择器导入的 Skill 没有目录，只有一份 `SKILL.md`：此时用 `sha256-content-v1`（对正文算），`source.kind` 是 `file-picker`。
- 缺 `SKILL.md`、跑出目录、或读不到字节时，条目**不会被丢弃**，而是记成 `compatibility.manifest: "missing"` 或 `unreadable: true`。

## 能力边界（已核实 / 未验证）

**已核实**
- 38 个测试全过（`npm run verify`）：frontmatter 合法/坏/嵌套、路径逃逸拒绝、哈希顺序无关、**同字节数改内容必变**、同名冲突、基线漂移、坏基线拒绝、文件选择器契约、离线契约、pending 立即返回 / 结算 / 取消、abort 边界。
- kit 检查器 `check.mjs . --load` exit 0，胶囊与面板在 `session.tab` / `features` × zh/en 四个组合都能画。
- 只读：`lib/` 中不含 `child_process` / `execSync` / `spawn(` / `fetch(` / `http`，由测试断言。

**未验证 / 已知限制**
- 面板与胶囊**未在真机 App 上点按验证**；只跑过 kit 的测试宿主与检查器。pending 的生命周期（立即返回、45s 超时、取消）由 kit 测试宿主模拟，不等于 App 端真机加载已验证。
- 文件选择器导入路径（`pickFile` / `readPickedFile`）未在真机验证：kit 的测试宿主对 `readPickedFile` 直接抛 `unsupported`，所以真实字节通路只能靠 App 侧。
- `SKILL.md` frontmatter 只解析**扁平标量**；嵌套（如 `metadata:`）跳过不猜。依赖嵌套字段的 Skill 会显示缺字段。
- 只读文件清单与 `SKILL.md`，**不读正文以外的语义**，不判断 Skill 内容好坏、是否夹带。
- 单个文件超过 512 KiB 时只记录体积，不读取内容，`hash.digestedFiles` 会小于 `fileCount`；此类超限文件的同长度内容变化无法被摘要检测。
- 宿主兼容范围：`dshGo.v = 1`；files picker 需要 App 与 bridge 协商 files 能力，任何协议 v1 的 App 都能渲染；`files` 能力只有协商时才出现导入按钮。

## 文件

| 文件 | 职责 |
|---|---|
| `lib/lock-core.js` | 纯函数：路径规范化、frontmatter、哈希、条目、锁文件、校验、diff、导出 |
| `lib/scanner.js` | 只读扫描：目录遍历、读 SKILL.md、跳过 node_modules/.git、单文件导入 |
| `lib/index.js` | 宿主半侧：注册面板与胶囊，状态目录读写 |
| `tests/*.test.js` | node:test，38 个 |
