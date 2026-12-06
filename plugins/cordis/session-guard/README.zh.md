# 会话守护

这是面向 DSH 0.2.2-rc.1 的 Cordis bundle，在 Web 输入框下方显示风险提醒。它读取公开的 `sessionStats` 与 `contextPressure` projection。交接操作只会把提示插入当前草稿，供用户检查和提交。

## 安装

在目标 Web Profile 中通过 DSH 插件管理器把本目录安装为 Cordis bundle，然后启用 `@local/session-guard` 插件行。DSH 默认 Web 组合提供 Host 侧 `sessionStats` projection 和基础 `contextPressure` projection。其他组合若没有相应 projection，该项按未知处理，不会触发对应提醒。

完整「统计」视图是独立功能。要启用它，请前往 **Web Plugins → Experimental plugins → More → Developer Tools**。会话守护不依赖 Inspector 诊断，也不会再添加一份统计视图。

## 提醒规则

以下任一已知条件达到阈值时，输入框下方会显示提醒。

- 全量日志的 `sessionStats.steps` 达到 80 个已结束步骤。
- 最近一次 `contextPressure.pressureTokens / contextPressure.contextWindow` 达到 0.75。

缺失或无效的 projection 视为未知，不按零处理。上下文压力字段是最近已知值，并非同一时刻的原子路由快照。模型切换期间，压力可能短暂搭配到另一个路由的窗口。请把它当作估算提示，不作为拦截条件或 Host 内存用量预测。

「准备交接」按钮通过公开的带修订保护的输入操作，把双语交接提示插入光标或选区位置，草稿由用户检查后再提交。插件不会自动提交。若已提供 `/compact`，提醒会将其作为另一种显式用户操作提及。

## 追加式日志边界

bundle 只读取 projection，不打开或扫描原始日志，不追加事件、不截断、不删除、不重写会话日志。插入交接提示只影响尚未发送的输入框草稿。Host 仍以追加式会话日志作为唯一事实来源。

会话守护通过提前提醒和交接提示缓解长会话风险。它不修复核心日志保留或虚拟化，也不修复 Web 历史分页，不能保证当前会话持续保持响应。

## 开发检查

在本目录运行以下命令。

- `npm run build` 从已测试的 helper 和 `client.template.js` 重新生成 `client.js`。
- `npm test` 运行阈值和交接操作测试。
- `npm run self-check` 检查 bundle manifest、本地化元数据、图标、projection 接缝、生成客户端和测试。
