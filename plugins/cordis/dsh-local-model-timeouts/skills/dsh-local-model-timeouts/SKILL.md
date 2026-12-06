---
name: dsh-local-model-timeouts
description: 诊断 DSH Ollama、LM Studio 和 OpenAI 兼容网关的流式中断。用于模型响应在长时间生成或无 chunk 间隔后被切断时，核对 provider streamIdleTimeoutMs、请求总时限和上游断连。
---

# DSH 本地模型流式超时

## 诊断步骤

1. 确认当前 Host、Profile、具体 provider 路由和 DSH 版本。不要只根据 Web 端显示名推断 provider id。
2. 查看 `llm-pi-ai` 路由配置中的 `streamIdleTimeoutMs`。DSH 默认值是 300000 ms。Web 目标 Profile 已声明 `@local/dsh-local-model-timeouts` 时，可在 Host 重载后到 Models → provider 卡设置。当前生产 Web 进程尚未完成重载/实显验收；此时通过 Profile 设置或插件管理器写入后回读配置确认。
3. 区分三种限制。`streamIdleTimeoutMs` 限制相邻流数据块间的空闲时间。`timeoutMs` / SDK RequestOptions.timeout 是单次请求总 deadline。Ollama、LM Studio、反向代理、VPN 或服务端可能有更短的连接和空闲时限。
4. 只在复现证明是 DSH 流空闲 watchdog 时调大设置。逐级从 10 分钟增到 15、20 分钟，每次只改一个边界，再用相同请求验证。该字段必须是正数，不能超过 2147483647 ms。
5. 记录发生时间、路由、首 token 与最后一个 chunk 的时间差、DSH timeout code、Provider/代理日志。避免保存密钥、请求正文或私人响应。
6. 如果提高 DSH 值后仍在固定时长中断，检查 Provider 和代理日志。DSH 设置不能延长远端主动关闭的连接。

## 验收

只有相同模型和请求在目标空闲间隔后仍成功、配置读回正确，且没有更短的上游断连，才记录为缓解。区分“设置已写入”和“端到端已验证”。

## 边界

此 Skill 指导排查，不自行修改 Host 配置，也不能覆盖代理、Ollama 或 LM Studio 自身限制。Provider 设置插件通过 DSH Models 页公开的配置表单写入单一路由字段。
