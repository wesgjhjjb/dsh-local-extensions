# local-dafeiyu-memory-interchange

dsh-go 原生「记忆迁移计划」插件。只做**确定性盘点**：不猜语义、不合并、不联网、不执行导入内容、不改写源文件。

配套 Skill 是 `dsh-memory-interchange`：**语义判断交给 Skill**，本插件只负责盘点、哈希、用户指定映射、dry-run 与可逆 JSONL 输出。

## 它做什么

1. 用户在系统文件选择器里显式选文件（最多 4 个，单个 ≤ 2 MiB）。
2. 只读解析 Markdown / JSON / JSONL —— **按内容嗅探格式，不信文件名**。
3. 每条记录保留：`source_file`、`source_record_id`、`content_sha256`、`raw_record_sha256`、`mapping_version`。
4. 报告三类情况，全部只报不改：
   - **同 id 不同内容** → `conflict`，两条并列保留
   - **同内容不同 id** → `duplicate_candidates`，只报告不合
   - **同义字段并存**（`content` 与 `body` 同时存在）→ `candidate`，不自动择一
5. 用户在面板里逐字段指定映射（`content` 取哪个字段、`id` 取哪个字段），先看 dry-run 计数，再决定写入。
6. 写入只落在插件自己的 `plugin-data` 目录，每次一个独立 run 目录。

## 映射规则（确定性，不含推断）

- 目标字段白名单：`id / content / created_at / updated_at / timezone / tags / kind / confidence`，白名单外的目标被**拒绝并报告**。
- 一个目标字段**只从用户点名的那个源字段取值**。用户显式映射了 `content ← body`，而某条记录没有 `body` 时，该行 `content` 为空并记入 `unmapped_fields` —— **不会回退到自动识别的 content 列**，那属于用户没要求的推断。
- 未映射的目标字段保留盘点时的值，逐行列入 `unmapped_fields`。
- 同一个源字段被映射到多个目标 → `collisions` 报告，不静默允许。
- 映射的源字段在所有记录里都不存在 → `problems` 报告。

## 输出

写入 `$DSH_HOME/dsh-go/plugin-data/local-dafeiyu-memory-interchange/runs/<时间戳>[-n]/`：

| 文件 | 内容 |
|---|---|
| `migrated.jsonl` | 每条记录一行，含映射结果、来源、双哈希、映射版本、状态 |
| `migration-manifest.json` | 源文件清单 + `file_sha256`、计数、映射、`source_untouched: true` |
| `rollback-manifest.json` | 回滚步骤：删除该 run 目录即可还原；源文件从未被写 |

run 目录用 `mkdir` 排他创建，重名自动顺延（`-1`、`-2`…），不会复用已有目录；文件用 `flag: 'wx'` 写，不覆盖。

## 真机未验证项（重要）

- **`readPickedFile(handle)` 的真实字节投递未在真机验证**。kit 的测试宿主对它有明确桩：`409 unsupported: selected-file byte delivery requires the production bridge upload routes`。本插件的处理路径（读字节 → 拒超大文件 → 逐文件记录失败原因）已由单元测试覆盖到「宿主不给字节」这一分支，但**真实选择器返回字节的完整链路只在真机上才成立**。
- 面板里的 `options` 单选控件、文件选择按钮的渲染位置，属于 App 端绘制，CLI 侧只能验证 schema，**未做真机 UI 验证**。
- 未验证大文件边界在真机上的实际耗时（2 MiB 上限是插件侧拒绝阈值，不是宿主限制）。

## 开发与验证

```sh
# 在本仓库的 plugins/native/local-dafeiyu-memory-interchange 目录运行
npm run verify                 # 单测及本地确定性检查，不依赖 kit
npm run verify:contract        # 依赖真实 kit 的宿主行为测试
npm run check:contract         # 真实 kit 包清单检查
npm run check:contract -- --lang zh
# kit 路径配置与验证边界见 ../README.md
```

## 目录：唯一开发源 vs 安装副本

这台机器上有**两份实体**（不是同一 inode 的硬链接，也不是符号链接）：

| 角色 | 路径 | 说明 |
|---|---|---|
| 唯一开发源 | `/root/workspace/dafeiyu-solutions/native-plugins/local-dafeiyu-memory-interchange` | 所有代码、测试、README 只在这里改 |
| 安装副本 | `$DSH_HOME/dsh-go/plugins/local-dafeiyu-memory-interchange` | App 实际加载的那份；由开发源**显式同步**得到 |

profile 的链接指向安装副本，不是开发源：

```
/root/.dsh/profiles/web/node_modules/local-dafeiyu-memory-interchange
  -> ../../dsh-go/plugins/local-dafeiyu-memory-interchange
```

### 同步规则

1. **只在开发源改代码。** 不要直接编辑安装副本 —— 下次同步会覆盖它，改动会丢。
2. 需要让 App 生效时，从开发源**显式同步**过去：

```sh
SRC=/root/workspace/dafeiyu-solutions/native-plugins/local-dafeiyu-memory-interchange
DST=/root/.dsh/dsh-go/plugins/local-dafeiyu-memory-interchange
rsync -a --delete --exclude node_modules --exclude .git "$SRC/" "$DST/"
```

   没有 rsync 时用 `rm -rf "$DST" && cp -r "$SRC" "$DST" && rm -rf "$DST/node_modules"`。
3. 同步后用安装副本再跑一遍 checker 与测试，并确认两份一致：

```sh
diff -r --exclude=node_modules --exclude=.git "$SRC" "$DST" && echo IDENTICAL
node ../scripts/check.mjs "$DST" --load --app 1.0.19 --lang zh
```

4. **只在首次安装**时执行 `dsh plugin --profile web add`：

```sh
dsh plugin --profile web add /root/.dsh/dsh-go/plugins/local-dafeiyu-memory-interchange
```

后续同步代码不需要重复 add；`lib/` 改动要用户在 App「引擎」页重启引擎才生效。
5. 装到 web profile 的是**指向安装副本的链接**：安装副本目录不能删，删了 profile 就断链。

### 规范持久路径

- 开发源：`/root/workspace/dafeiyu-solutions/native-plugins/local-dafeiyu-memory-interchange`
- 安装副本：`$DSH_HOME/dsh-go/plugins/local-dafeiyu-memory-interchange`（`DSH_HOME` 默认 `~/.dsh`）
- 运行时数据：`$DSH_HOME/dsh-go/plugin-data/local-dafeiyu-memory-interchange/`

三处互相独立：开发源可删可重建，安装副本由同步生成，plugin-data 里有真实产出，**同步不会碰 plugin-data**。

## 边界

- 不联网、不下载、不执行导入文件里的任何内容。
- 不扫描目录，只处理用户在选择器里逐个选中的文件。
- 不读取 `$DSH_HOME` 之外的东西；写入只在 `plugin-data` 下。
- 不做语义合并 —— 那属于 `dsh-memory-interchange` Skill 的判断范围。
