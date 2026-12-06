# 圆桌（local-roundtable）开发契约 v1

## 产品
dsh-go 手机 App 原生插件。用户从输入框上方/面板里发起圆桌：写需求 → 多个"岗位智能体"（不同模型、可不同 API key）并行发言 → 主持人汇总成可执行方案 → 一键把方案送进输入框交给主智能体执行。

## 目录（只有 Lead 改 package.json / cordis.patch.yml / lib/index.js）
- `package.json`、`cordis.patch.yml`、`lib/index.js`、`lib/store.js`、`lib/adapters.js`、`lib/state.js` — Lead
- `lib/providers.js`、`lib/orchestrator.js`、`test/*.test.mjs` — 队友 orc 拥有 providers/orchestrator 两个文件
- `lib/view.js`、`test/view.test.mjs` — 队友 ui 拥有 view.js

写文件范围互不重叠。"改别人的文件"一律先发消息给 owner。

## 成员（member）数据结构
```json
{
  "id": "m1",
  "name": "架构师",            // 岗位/昵称，≤ 8 字
  "model": "GLM-5.3-Flash",   // 模型 id
  "source": "dsh",             // "dsh" 用引擎已配置的 provider；"custom" 用自定义 baseURL+apiKey
  "provider": "custom-1",      // source=dsh 时必填
  "baseURL": "https://.../v1", // source=custom 时必填，OpenAI 兼容
  "apiKey": "sk-...",          // source=custom 时必填，只在磁盘，不进视图
  "api": "chat",               // "chat" = POST /chat/completions；"responses" = POST /responses
  "enabled": true
}
```

## 模型调用接口（Lead 实现 adapters，orc 的 orchestrator 接收注入的 callModel）
```js
// callModel(member, messages, { onDelta, signal, maxTokens }) -> Promise<{ text, ms }>
// messages: [{ role: "system"|"user"|"assistant", content: "..." }]
// onDelta(textChunk: string) 可多次调用；失败抛错（Error.message 是给用户看的中文短句）
```
- source=dsh：Lead 用 ctx.llm.stream 实现（已实测：需要 messages 为 [{role:"user",content:[{type:"text",text}]}] 形式；先等 listProviders() 非空；reasoning-delta 丢弃，text-delta 拼接；maxTokens 默认 1600，因为推理模型会先烧 token）。
- source=custom：orc 在 providers.js 实现 fetch 版（见下）。

## providers.js（orc）
```js
export async function callOpenAICompatible(member, messages, { onDelta, signal, maxTokens, timeoutMs } = {}) -> { text, ms }
```
- 默认 `api: "chat"`：POST `{baseURL}/chat/completions`，body { model, messages, stream: true, max_tokens }。
- `api: "responses"`：POST `{baseURL}/responses`，body { model, input: messages 映射, stream: true, max_output_tokens }；解析 `response.output_text.delta` 事件。
- baseURL 末尾斜杠要处理；带 Authorization: Bearer <apiKey>。
- SSE 解析：按 \n\n 分事件，忽略 "[DONE]"，`choices[0].delta.content`（chat）累加并回调 onDelta；兼容非流式 JSON 回退（stream 失败或返回 json 时读 choices[0].message.content / output_text）。
- 超时（默认 90s）与 abort：signal 取消时抛 Error("已取消")；HTTP 非 2xx 抛 Error(`接口返回 <状态码>：<前 200 字响应>`)；网络错误抛中文短句。
- 纯 Node 20+（node:http/https 或 fetch 都行），无第三方依赖。不打印、不记录 apiKey。

## orchestrator.js（orc）
```js
export const DEFAULT_ROLES = [...] // 见下
export async function runRoundtable({ requirement, members, history = [], callModel, onEvent = () => {}, signal } = {}) -> { messages, summary, roundId, ms }
```
- members 已过滤掉 enabled=false，按顺序最多 4 个；没有成员时抛 Error("还没有可用成员")。
- 角色提示（中文，要求 ≤ 900 字、纯文本、不要 Markdown 表格）：每个成员 system =
  "你是圆桌会议的<name>。你的职责：<roleHint>。只输出你自己的发言，简短、具体、可执行，不要复述需求。"
  roleHint 按 name 关键词映射：含"架构/拆解/产品" → 拆成子任务与分工，指出依赖和验收标准；含"评审/挑刺/测试" → 找漏洞、遗漏、边界与反对意见，并给修正建议；含"执行/工程/开发" → 给具体实现路径与关键步骤；含"汇总/主持" → 不参与第一轮（见下）；其它 → 从你的岗位视角给出建议。
- 第一轮：所有非主持人成员并行（Promise.all，各自 callModel）。onEvent:
  `{ t: "member-start", memberId }`、`{ t: "member-delta", memberId, text }`（增量）、
  `{ t: "member-done", memberId, text, ms }`、`{ t: "member-error", memberId, message }`。
  单个成员失败不影响其他人（error 事件 + 空发言）。
- 主持人：members 里第一个 name 含"汇/主持"的，否则第一个成员。主持人汇总：system 为"你是圆桌主持人…"，user 含【需求】+ 每个成员的【发言】+ 要求输出：结论、分工表（岗位→任务→产出）、关键风险、下一步 4 块；≤ 1200 字；纯文本。事件 `{ t: "summary-start" }` / `{ t: "summary-delta", text }` / `{ t: "summary", text }`。
- history：[{ role:"user"|"assistant", content }] 直接拼在 requirements 前作为上下文（最多最近 6 条，每条截断 800 字）。
- 返回 messages: [{ memberId, name, model, text, ms, error?:string }]，summary string。
- 所有文本清洗：去掉 ANSI、压缩 3 个以上连续换行、单条 ≤ 4000 字。

## view.js（ui）
```js
export function buildRoundView(data, caps) -> object   // 圆桌面板，根节点 v:2
export function buildMembersView(data, caps) -> object // 成员设置面板，根节点 v:2
```
### data（Lead 的 data feed emit）
```js
{
  stage: "idle"|"running"|"done"|"error",
  requirement: string,            // 本轮需求
  draft: string,                  // 输入框草稿（表单绑定 data.draft）
  picked: string[],               // 选中的成员 id（没用可忽略）
  members: [{ id, name, model, busy, error }],
  messages: [{ id, name, model, role, text, ms, error }],  // 最近 30 条
  summary: string, summaryName: string,
  stats: { rounds, cps, ms },     // cps = 本轮调用次数
  error: string, hint: string
}
```
### 圆桌视图要求
- 标题区：当前阶段（空闲/进行中/已完成）与参与成员数；running 时显示进行中提示。
- 消息区：按 messages 顺序画"群聊"感：每条 `avatar`/`badge` 显示岗位名，正文 text，附加模型名小字；长文本 ≥ 800 字用 `codeBlock` 或折叠（`collapsible`）避免爆预算。
- 输入区：`form`（submit 动作 id `run`，submitLabel "开始圆桌"）内含 `textField`（bind `data.draft`，label "这次要做什么"，多行/长文本可用 select 方式看 schema）与 `chips` 或 `select`（选参与成员，bind `data.picked`，多选可选）。表单不加会超预算的字段。
- 操作区：`actions`：采纳方案 → `adopt`；成员设置 → `{id:"open",args:{panel:"members"}}`；清空 → `clear`。
- 预算：≤ 32 KiB / 120 组件 / 8 层；文本字段按 schema 长度上限截断；没有消息时用 `emptyState`。
### 成员视图要求
- 列出成员：岗位名、模型、来源（引擎/custom）、启用状态；每行一个删除按钮（action `remove`，args {id}）。
- `form`（submit `add`）：岗位名、模型 id、来源 select（dsh/custom）、provider（source=dsh 时）、baseURL、apiKey（source=custom 时）、api select（chat/responses）。
- 说明文字：自定义 API 需要 OpenAI 兼容；key 只存在手机本机配置文件。
- 行动作：测试连通性 → `test`，args {id}。

## 验证

当前仓库缺少下列自动化测试文件，以下为待满足的验收目标，不能视为已验证。`npm test` 会明确报告无测试；kit 配置和验证边界见 `../README.md`。
- orc：`node --test test/` 全绿，覆盖 SSE 解析/超时/错误/并行/失败隔离/主持人汇总。
- ui：`node test/view.test.mjs` 全绿，遍历视图断言：根 v:2、组件都在 schema 的 node.type 枚举内、无未知字段、估算 JSON 体积 < 32 KiB、组件数 < 120、深度 < 9、所有 action id 是字符串或有 id。
- Lead 最后跑 `npm run check:contract` 必须无错误。
