# 原生插件开发验证

本目录的开发命令从仓库源码运行；运行插件本身不依赖本页的测试工具。公共脚本位于 `scripts/`，不要把原生插件单独打包后的 npm 开发脚本当作独立 SDK。

## 纯测试与 kit 测试

在仓库根目录：

```sh
# 唯一有 npm 测试依赖的原生项目；使用锁文件，禁用安装脚本
npm ci --prefix plugins/native/local-skill-bench --ignore-scripts --no-audit --no-fund
node plugins/native/scripts/test.mjs unit
# 工具链自身的命令回归也由上述 unit 命令执行
node --test plugins/native/tests/portability.test.mjs
```

每个原生插件目录统一提供 `npm test`、`npm run test:unit` 和 `npm run verify`，三者运行不依赖 kit 的单测及本地确定性检查；单包没有匹配单测时，`verify` 会非零退出并报告覆盖缺口。`npm run test:contract` 运行 kit 宿主行为测试；缺 kit 会非零退出，不会跳过后当成通过。支持合约验证的包以 `npm run verify:contract` 组合 contract 测试与 checker。`node plugins/native/scripts/test.mjs all` 同时运行两类，要求 kit 存在。可在模式后追加插件名限定范围。

这里的 contract 指针对外部原版 kit 的清单、视图、效果及处理函数行为检查。kit 自带 `createTestHost` 是测试宿主，并不连接已安装桥接或手机 App；它通过不等于真机、真实文件选择器、模型或生产宿主契约通过。纯测试里的合成 ctx / executor 同样不能证明真实宿主兼容性。本仓库没有复制、重实现或打包 kit。

## 显式依赖解析

按以下顺序解析 kit 根目录，不搜索别的用户目录或全局 npm 安装：

1. 非空 `DSH_GO_PLUGIN_KIT`（必须是绝对路径，配置错误立即失败，不回退）。
2. `$DSH_HOME/skills/dsh-go-plugin/kit`，`DSH_HOME` 为空时取当前用户的 `~/.dsh`。

kit 必须来自另行取得并核对的可信、兼容来源；本仓库不提供其下载地址或再分发许可保证。该工具至少应包含 `lib/testing.js`、`bin/check.mjs` 及其引用的桥接与 schema 文件。仅有同名空文件或自制 mock 不构成契约验收。

```sh
export DSH_GO_PLUGIN_KIT=/absolute/path/to/dsh-go-plugin/kit
node plugins/native/scripts/test.mjs contract
node plugins/native/scripts/check.mjs plugins/native/local-dafeiyu-manifest-audit --load --app 1.0.19
```

每个插件均提供 `npm run check:contract`（`--load --app 1.0.19`）。已有 `check` 含义保留：skill-bench 的 `npm run check` 是语法检查。需要本机 kit 时使用 Node >=22.19；错误会给出缺失路径和环境变量修复方法。

## 当前覆盖缺口

- `local-roundtable` 目前有两项纯逻辑单测，覆盖空需求拒绝及发言席失败隔离与主持人汇总。`CONTRACT.md` 中 SSE、超时等目标仍未覆盖；runner 对没有匹配测试的其他插件仍会报告覆盖缺口，不能把缺少测试说成通过。
- `local-team-board` 与 `local-dafeiyu-persona` 现在有 kit-free 纯单测，覆盖公开插件入口和本地逻辑；kit 合约仍单独测试。
- `local-skill-bench` 的现有测试为纯逻辑或合成适配器测试，没有 kit 宿主行为套件；可单独跑 checker，但真实宿主和真机仍需独立验收。
- `local-skill-diagnostics`、`local-presend-redact` 的原混合文件已拆分，kit 缺失不再阻断扫描/脱敏纯逻辑测试。

runner 没有匹配文件时会打印明确的覆盖缺口，允许纯测试 CI 验证其他插件；这不是该插件验证成功的声明。任何 contract 请求都先要求真实 kit 可用，包括当前没有 contract 文件的插件。
