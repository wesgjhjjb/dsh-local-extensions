# DSH 本地模型流式超时

这是面向 DSH Web 0.2.2-rc.1 的独立 Cordis Client bundle。它在 Models 页每个 `llm-pi-ai` provider 卡片增加逐路由 `streamIdleTimeoutMs` 编辑控件。控件使用公开的 `settings.models.provider-card` 插槽和 `llm-pi-ai` 配置表单。

## 安装

0.1.5 已通过 `.tgz` 注册到当前 Web Profile。当前 DSH Web app preset 声明了 Models provider-card 插槽，bundle 注入 Models 与设置客户端包。生产 Web 进程尚未重载，页面实显仍未验收。Host 重载后可在 Models 编辑对应 provider 卡片。插件只通过带 revision fence 的设置表单写入它拥有的路由超时字段。

## 行为

- 通过配置表单 revision fence，只写 `providers/<route>/streamIdleTimeoutMs`。
- “恢复继承值”只移除该路由自己的超时覆盖。
- 接受 DSH Node timer 上限 2,147,483,647 毫秒以内的正有限数。
- 显示当前生效值、继承值、只读状态和未配置状态。
- 界面提供中英文案。

`streamIdleTimeoutMs` 限制流中相邻数据块的空闲间隔。`timeoutMs` 是整个请求的总 deadline。二者都不能阻止 Ollama、LM Studio、模型提供方、代理或网关更早关闭连接。调大超时也会让真正挂起的请求等待更久。

## 开发

运行 `pnpm install`、`pnpm run build`、`pnpm run verify`。开发时由 client watcher 重建 Web 模块。只有同一源码 checkout 中正在运行 DSH Web 开发 watcher 时，Profile HMR 才能无刷新加载插件变更。生产 Host 使用其正常 rebuild/reload 流程。

测试覆盖路由隔离、revision fencing、恢复继承值和超时范围；构建检查确保 client bundle 可复现。以上检查尚不能替代在活动浏览器中的视觉和真实 Provider 端到端验收。
