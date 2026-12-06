# 清单诊断 · local-dafeiyu-manifest-audit

dsh-go 手机原生插件。**只看清单文件**的静态检查：分析你选中的 `package.json` /
`package-lock.json` / profile JSON，报告重复包、版本不匹配、缺 DSH 兼容字段、同名贡献 id。

## 它不是运行时健康检查

这是本插件最重要的一条边界：

- 它**不安装、不加载、不执行、不沙箱**任何插件。
- 它**不代表运行时健康**：清单写得再对，插件在运行时的行为、崩溃、耗时、Token 用量它一概不知道。
- 拿不到的数据一律写 unknown，不估算、不编造。

面板第一行就写着这句话，Markdown 导出的导语里也写着。名字从原来的 `runtime-audit`
改成 `manifest-audit`，就是为了不让「诊断」被读成「运行体检」。

## 它不做什么

- 不浏览市场、不装插件、不接管更新 —— 那是市场管家的职责，本插件不重复。
- 不递归扫描磁盘：只看你用系统选择器选中的文件，最多 4 个。
- 不测量运行耗时或 Token 用量。

## 看什么

| 项 | 含义 |
| --- | --- |
| 重复包 | 同一包在 lockfile 里解析出多个版本，给出每个副本的路径 |
| 版本不匹配 | 声明的 `^x.y.z` 下限高于实际解析版本 |
| 缺兼容字段 | 声明了 `dsh`/`dshGo` 但缺 `dsh.bundle.patch` 或 `engines.dsh` |
| 同名贡献 id | `dshGo.contributes` 里同一 id 出现在多个插槽（桥接会拒绝） |

报告把 **事实**（读到几个文件、几个包）、**风险**、**未判定** 分成三段，不混在一起。

## 边界

- 文件选择需要 App 协商 `files` 能力；不支持的 App 会看到说明文字，不会看到死按钮。
- 单文件上限 4 MiB，超限或读不到的文件会作为「未判定」列出原因，不会被静默丢弃。
- 分析是所选文件文本的纯函数：同样的输入永远得到同样的结论。
- **未验证**：未在真实 dsh-go App 上做过端到端点击验证；仓库内测试只覆盖清单解析、picker 效果、
  句柄读取、视图绑定和 checker。真机选择器行为需要装到手机上确认。

## 安装

```sh
# 开发源同步到 Host 持久插件目录后安装
SRC=/root/workspace/dafeiyu-solutions/native-plugins/local-dafeiyu-manifest-audit
DST=/root/.dsh/dsh-go/plugins/local-dafeiyu-manifest-audit
mkdir -p "$DST"
cp -r "$SRC/". "$DST/"
dsh plugin --profile web add "$DST"
```

装的是指向该目录的链接，目录不能删。改 `lib/` 后需在 App 的「引擎」页重启引擎。

## 开发

```sh
npm run verify                 # 单测及本地确定性检查，不依赖 kit
npm run verify:contract        # 外部原版 kit 测试宿主与 checker
npm run check:contract -- --json
# kit 路径配置与验证边界见 ../README.md
```
