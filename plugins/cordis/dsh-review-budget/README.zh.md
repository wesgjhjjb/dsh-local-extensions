# DSH Auto Review 请求护栏

此 Cordis bundle 在公开的 `llm/stream` waterfall 最前端拦截 `purpose: 'auto-review'` 请求。它会在 Provider 分发前限制每个 Session 获准的审查请求数；放行的流只读取、原样转发一次，并在正常结束后累计 Provider 返回的 usage chunk。使用 `/review-budget` 查看进程内计数与已报告 usage。

## 限制

默认每 Session 最多 100 次请求，每个进程同时跟踪最多 512 个活动 Session。可在 `@local/dsh-review-budget` 插件行配置 `maxRequestsPerSession` 与 `maxTrackedSessions`。只有跟踪槽位全部占满时，新 Session 才会在 Provider 调用前 fail closed。DSH 发出 `session/disposed` 后会删除该 Session 的计数并释放槽位；进程重启也会清空计数。

这是请求数护栏，不是 Token 或金额硬上限。usage 统计依赖 Provider 返回有效 usage chunk。缺 usage、请求错误或流被取消时均标记 unknown。Token 数只用于诊断，不可直接换算成账单金额；本包不包含价格表。

通过 DSH 插件管理器把本目录安装为目标 Host 的 Cordis bundle 并启用 `@local/dsh-review-budget` 行。安装前运行 `npm run verify`。0.1.6 通过公开 Cordis `ctx.on` API 订阅 `session/disposed`。测试覆盖真实 Cordis Context 和 SessionStore 下的启动、销毁事件释放容量及生命周期清理。打包不会安装或重载 Profile。
