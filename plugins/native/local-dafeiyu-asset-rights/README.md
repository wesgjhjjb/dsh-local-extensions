# 素材许可清单 · local-dafeiyu-asset-rights

dsh-go 手机原生插件。你在加号面板点「素材许可」，用系统选择器挑 README / LICENSE / NOTICE / manifest 文件，插件**只读这些文件**，算 sha256，按「代码 / 素材」分层记录许可，缺信息标 unknown / hold，导出一行一条的 JSONL。

它不做的事：不联网、不下载素材、不递归扫盘、不改原文件、不给法律结论。

## 装在哪、怎么装

```sh
# 开发源同步到 Host 持久插件目录后安装
SRC=/path/to/dafeiyu-solutions/native-plugins/local-dafeiyu-asset-rights
DST=$DSH_HOME/dsh-go/plugins/local-dafeiyu-asset-rights
mkdir -p "$DST"
cp -r "$SRC/". "$DST/"
dsh plugin --profile web add "$DST"
```

装的是指向该目录的链接，目录不能删。

## 和 Skill 的分工

| 谁 | 做什么 |
|---|---|
| 本插件 | 确定性采集：文件的 kind/layer、许可标识、限制条款、sha256、unknown/hold、JSONL 导出 |
| `dafeiyu-asset-rights-audit` Skill | 复杂判断：来源链、跨仓库引用、角色设计权利、该不该上架、怎么向作者求证 |

插件只回答「这份文件里写了什么、字节摘要是什么」。Skill 才处理「这算不算能用」。

## 分层规则（`layer`）

| 文件 | kind | layer |
|---|---|---|
| `LICENSE` / `LICENSE-MIT.txt` / `COPYING` | license | code-or-package |
| `NOTICE` / `THIRD-PARTY` / `CREDITS` | notice / credits | asset |
| `README.md` | readme | mixed |
| `*.json` / `*.yaml` / `*.toml` | manifest | code-or-package |
| `*.png` / `*.webp` / `*.gif` / `*.svg` | image | asset |
| 其它 | other | unknown |

**代码 MIT 不代表图库也是 MIT**：同一份 `LICENSE` 记 `code-or-package`，图片文件单独记 `asset`，两者不会互相覆盖。

## unknown 与 hold

一条记录只要满足任一条就是 `status: "hold"`：

- 没识别出任何许可标识（`license: "unknown"`）
- 声明了非商业限制（`noncommercial`）
- 声明了禁止再分发（`no-redistribution`）
- 许可文件短到不像真许可（< 40 字符）

同时出现多份许可时 `license: "multiple"`，`licenses` 数组列出全部（如 `["MIT","Apache-2.0"]`），**不替用户合并成一份**。

## 导出的 JSONL

写到 `$DSH_HOME/dsh-go/plugin-data/local-dafeiyu-asset-rights/asset-rights.jsonl`，同时尽量复制到剪贴板（超过 7800 字符时复制前段）。

```json
{"file":"repo/LICENSE","kind":"license","layer":"code-or-package","source":{"kind":"user-picked-file","location":"repo/LICENSE"},"licenses":["MIT"],"license":"MIT","restrictions":[],"status":"recorded","holds":[],"substantive":true,"hash":{"algorithm":"sha256-content-v1","value":"<64 hex>","bytes":145}}
```

- `sha256-content-v1` 是对**你选中文件的原始字节**算的，用来同其他清单对账。
- 选择上限：一次最多 4 个文件，单文件 256 KiB，且只读你挑的那几个文件。

## 能力边界（已核实 / 未验证）

**已核实**
- `npm test` → 20 个测试全过：多重许可、缺许可、非商业限制、过短许可、错误文件、超大文件、重选去重、sha256 稳定性、JSONL 导出、离线契约。
- `check.mjs . --load --json --app 1.0.19` exit 0，面板在 4 个组合（session.tab/features × zh/en）都能画。

**未验证 / 已知限制**
- **未在真机 App 点按**：面板、加号工具、系统文件选择器、`readPickedFile` 真实字节通路都只跑过 kit 测试宿主（该宿主对 `readPickedFile` 直接抛 `unsupported`，测试通过注入的 reader 验证逻辑）。
- 许可识别是**关键词匹配**，不是 SPDX 解析：自定义措辞、少见许可证、只有链接的 LICENSE 会落到 unknown。
- 只读你挑选的文件，**看不见图片本身的内容**，也无法判断素材是否真的属于该仓库。
- 不做法律判断：`recorded` 只表示「文本里识别到了许可」，不表示「可以商用」。
