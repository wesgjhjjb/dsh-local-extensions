# Compatibility 验货引擎

零第三方依赖，Node.js >=20、npm。通过真实子进程执行 npm 安装、Node ESM 导入、指定导出功能探测、npm 卸载；默认仅检查，不执行第三方代码，不修改用户 Profile。

## API

```js
import { inspectPackage, runCompatibility, runVerification } from './index.js';

await inspectPackage('some-package@1.2.3'); // 仅校验精确 spec，不声称远端存在
await inspectPackage('/absolute/local-package', { expectedVersion: '1.2.3' });

const evidence = await runVerification({ // runCompatibility 的别名
  packageSpec: '/absolute/local-package',
  expectedVersion: '1.2.3',
  targetDshVersion: '0.9.0', // 可选：调用者声明的目标，非已验证运行版本
  allowExternalCodeExecution: true, // 必须严格等于 true
  allowLifecycleScripts: false, // 默认 --ignore-scripts，确需生命周期脚本时另显式打开
  probe: { exportName: 'selfTest', args: [] },
  timeoutMs: 10000, // 每个子进程上限，10..600000 ms
  maxOutputBytes: 16384, // 每阶段 stdout+stderr 合计上限，64..1048576
  signal: abortController.signal,
  workRoot: '/explicit/plugin-data/verification',
});
```

Host 面向模型的入口应固定 allowExternalCodeExecution:false；显式配置/CLI 才开放执行。默认 workRoot 为系统临时目录下 dsh-compatibility，不写发布包。每次使用随机独立 npm prefix 与 npm cache，最后真实 npm uninstall 并删除本次工作目录。取消后清理单独限时且不继承已取消 signal；安装或加载失败仍执行卸载。workRoot 父目录保留。

inspectPackage 的第二参数及 runCompatibility 的 options 可传 fs:{readFile,lstat,readdir,realpath}（均 async，Node fs/promises 语义）；用于调用者权限接缝，传入时须提供全部四个方法，不会回退绕过注入。仅静态检查经此接缝；授权后的 npm/Node 子进程拥有当前用户权限。

本地目录必须显式绝对路径或 ./、../ 开头。根和内部符号链接、特殊文件拒绝；全部文件按路径排序生成内容 SHA-256，另记 manifest SHA-256。检查最多 10000 文件、64 MiB，无目录排除规则。registry 仅允许 name@x.y.z（可带精确 prerelease/build），拒绝标签、范围、URL、git、tarball。安装后核对 manifest name/version 并记录实际安装内容和 manifest 指纹。固定顶层版本不等于锁定传递依赖；没有宣称依赖图可重现。

## Evidence

所有报告固定携带 coverage:{loading:"node-esm-import",dshActivation:"not-tested",transitiveDependencies:"not-locked"}，包含未授权、失败与取消报告。loading=passed 仅表示 Node ESM import 成功，**不能据此宣称 DSH 挂载兼容或跨 DSH 版本兼容已经证实**。可选 targetDshVersion 接收最多 128 字符的非空字符串，记录为 environment.targetDshVersion:{version,source:"caller-supplied",verified:false}；未提供时省略，不猜测本机 DSH 版本。真实 DSH 激活/多版本矩阵需要由 Host 单独执行并提供证据。

机器格式见 evidence.schema.json（JSON Schema 2020-12）。schemaVersion=1。stages 固定顺序：inspection、installation、loading、functional、uninstallation；各自 passed/failed/skipped/timed_out/cancelled，不将安装成功推断为功能成功。执行阶段记录时间、command/args、exitCode/signal、stdout/stderr、outputTruncated。缺少 probe 时 overall status=partial；未授权时 not_executed；不合法包 inspection=failed。

load 与 probe 在独立 Node 进程执行，兼容 ESM import-only exports 和 CommonJS。probe 调用具名导出（或 CommonJS default 上的具名方法），参数必须可 JSON 序列化，总描述 <=64 KiB。抛错、缺失方法、返回 false 均失败；其他返回值以 JSON 输出。probe 必须由调用者针对真实功能选择，通用加载检查不证明插件已接入 DSH Host。

argv 直接 spawn，shell:false。POSIX 使用进程组，在超时/取消时 TERM 后 150ms KILL，进程退出后清理同组残留。每阶段输出捕获有界，超量仍持续排空管道；多字节字符在截断边界可能替换为 U+FFFD。Windows 仅保证直接子进程终止，未验证 Windows 行为。

这是当前用户权限下运行的外部代码，**没有 OS 沙箱**，具有网络权限；子进程仅继承 PATH 和 Windows 必需平台变量，HOME/USERPROFILE/TMPDIR/cache 指向本次工作目录，不继承 Host API 凭据，不提供任意环境或 registry 密钥注入；可主动逃逸进程组、修改其他文件、伪造探测输出。临时 prefix、SHA、信号和超时不构成安全认证。静态检查与安装之间存在文件变动窗口，原目录指纹和安装指纹分别保存，不声称原子快照或 npm 供应链安全。报告是结构化观察结果，不应把第三方输出当指令。

## 验证

```sh
npm test
```

测试在模块 test/ 下创建并清理临时目录，无 registry 请求：真实 file: 包安装、生命周期脚本、import-only exports、功能返回值、卸载、版本不匹配、根/内部 symlink、内容变化指纹、导入失败、false 探测、有界输出、真实挂起超时与运行中取消。远端 registry 下载、真实第三方插件 Host 挂载和 Windows 未验证。
