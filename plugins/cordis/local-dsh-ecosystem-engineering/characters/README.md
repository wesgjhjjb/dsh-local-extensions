# Character pack audit

零依赖 Node.js ESM 模块，只读检查用户选定的已解压目录。不会执行素材代码、安装到 Profile、下载模型、调用 Core、渲染舞台或发布素材。

## 使用

需要 Node.js 22+。不需要 npm install。

~~~js
import { auditCharacterPack, DEFAULT_LIMITS } from './index.js';

const report = await auditCharacterPack({
  root: '/absolute/path/to/selected-pack', // 或 directory
  format: 'auto', // auto | dsh-go-pet-v1 | live2d-model3
  // manifest: 'character/avatar.model3.json',
  // limits: { maxJsonBytes: 131072 }, // 只能收紧默认上限
  // signal: abortController.signal,
});
console.log(JSON.stringify(report, null, 2));
~~~

~~~sh
npm test
~~~

测试只在本模块 test/.tmp/ 内创建独立目录并在每个用例后删除其夹具，不修改共享 root、Host 或 Profile。测试数据是手写 schema 夹具、Python 标准库独立生成的 1×1 PNG 和模拟 MOC3 文件头，没有附带第三方角色素材。模拟 MOC3 只验证文件头逻辑，不能证明真实模型加载。

## 公开结果

- schemaVersion: 1；format 为已识别格式或 unknown；manifest 为相对路径。
- ok 仅表示本模块实现的静态结构与文件边界检查没有 error。warning 不改变 ok，许可 unknown 不影响结构检查。
- issues: [{severity, code, path, message}]，每项说明具体失败或未知证据。文件系统错误保留错误码，不回传可能含敏感信息的原始异常文本。
- assets: [{path, bytes, kind, referenced, mode, executable, worldWritable}]，含未引用文件。kind 为 json/png/moc3/audio/uninspected。素材权限仅报告，不授予权限。
- mappings: [{source, target, status}]。宠物的状态、反应、tiers、idlePool、bonus、roam 检查其动画存在；Live2D 只检查显式 adapter 中的资源引用，不从名字猜情绪。
- permissions: {requested, granted: []}。manifest 的 permissions 字段只记为声明；角色数据不能授予网络、Shell 或系统权限。
- license: {status, declared, redistribution: 'unknown', layers: {code, images, characterDesign}}。有非空许可声明为 declared，不等于已核实授权。三层权利均保持 unknown，不由文件名、作者名、mtime、代码仓库许可推导图片或角色设计授权。
- targets: [{target, status, reasons}]；runtimeVerified 永远为 false。

无效 API 参数（非绝对 root、非法 limits 或缺少 IO 方法）抛 TypeError；读取/格式失败返回 ok:false。取消抛出 AbortSignal.reason（默认 AbortError），不会包装为成功报告。

## 支持与适配矩阵

| 输入 | dsh-go 像素宠物 | 旧版宠物 | dsh-go 伙伴小屋 | Harness Web |
|---|---|---|---|---|
| pack.json / schema 1 + PNG 精灵表 | 静态通过后 static-checked | reaction 全为字符串才 static-checked | unsupported | unknown |
| model3 Version 3 + 本地资源 | unsupported | unsupported | unknown；只核查静态引用 | unknown |
| 原图、GIF/APNG、clawd theme、Aseprite 导出、model.json/Cubism 2、zip | 不直接支持；先由专用转换/解包流程处理 | 同左 | 不直接支持 | unknown |

拒绝的已识别格式为 incompatible；未取得运行时证据的目标为 unknown。static-checked 不承诺完整 App importer 等价、不表示真机安装或视觉验收。混合宠物/model3、多份 model3 必须显式指定 manifest 或 format，避免猜入口。

宠物检查覆盖 schema/id、整数尺寸/scale、contentBox、Float box×scale 与帧尺寸一致性、PNG 平面文件名、动画帧索引/时长、状态和反应映射，以及实际 PNG 签名、CRC、chunk 顺序/终止、颜色格式、调色板、透明度、禁用 APNG/文本元数据、有界解压、解压长度/滤波和帧越界。PNG 上限为每边 4096、RGBA 估算 16 MiB、最多 64 张表。其它可选 App 行为（完整 timings/随机权重/视觉取景等）未复刻；最终仍需手机导入检查。

Live2D 检查 Version 3、Moc/Textures、可选 Physics/Pose/DisplayInfo/UserData、Expressions、Motions 及 Sound 引用。MOC3 只检查标识；表达式检查 Type/Parameters，动作检查 Version/Meta/Curves；不解析 moc 二进制、Core ABI、运动曲线语义或声音解码。纹理目前复用严格 PNG 检查，可能比某些 Cubism 工具链更保守。未知 FileReferences 字段明确 warning，不假装已解析。

检查与 model3 同目录的 adapter.json 或 character/adapter.json。emotion/action 名单、禁用 framing/额外字段、有限非零 scale/offset、不能覆盖眼睁开通道等边界来自当前 App 共用契约。expression 使用 model3 的 Expressions.Name，motion 使用 Motions 中的 File；这只是可复查的静态标识，不代表 App 舞台别名等价。资源存在也只能得到 effect-unverified，不能代替 App 的 verifiedEffects、参数白名单、规则快照、moc 指纹和 zones 几何证据。未提供适配表不会自动生成动作情绪映射。

## 安全与 Host 接入

默认限制：JSON 256 KiB、单文件 8 MiB、整包 48 MiB、最多 256 个目录项（含目录）、最多 16 层。limits 只能收紧；JSON 必须合法 UTF-8 且顶层为对象。所有文件先盘点后读取；未引用文件也计体积。禁止绝对资源路径、URI、Windows 驱动器、反斜线、NUL、空路径段、. 和 ..，并拒绝整个树和 root 祖先中的符号链接、特殊文件。资源引用是相对于 manifest 的规范本地相对路径；即使 .. 指回包内也拒绝。

默认 Node IO 逐段 lstat/realpath 验证，读取前复查，再通过 O_NOFOLLOW 和有界 FileHandle.read 读取，不使用无界 readFile。报告可执行/其它用户可写权限及脚本/HTML/二进制扩展名；不会运行它们。不进行 OS 沙箱隔离，也不保证在恶意进程并发替换父目录时构成原子的目录快照；此类输入应先复制到调用方控制的只读快照目录。

Host 必须先通过调用 Agent 的 ctx.fs 权限接缝验证 root，不能把模型给出的任意本机路径直接传给默认 Node IO。也可注入 io={lstat,realpath,readdir,readFile}：方法采用 node:fs/promises 的路径/返回语义，lstat 需要 isFile/isDirectory/isSymbolicLink、size、mode，readdir 返回名称数组，readFile 返回 Buffer/Uint8Array 并接收 {signal,maxBytes}。注入器必须自行落实权限、最大读取量和取消；本模块仍复查长度与文件变化，但不能阻止注入器先进行无界分配。lstat 会验证到文件系统根目录的全部祖先，注入器要能执行这种元数据检查。缺少可靠 realpath/symlink 语义的远程 provider 应由 Host 拒绝，而非降级到本地 fs。

来源与核查边界见 [SOURCES.md](./SOURCES.md)。
