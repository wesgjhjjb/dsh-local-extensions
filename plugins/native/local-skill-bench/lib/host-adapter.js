import { createHash } from "node:crypto";

// Never persist raw gateway errors; some include request headers or credentials.
export function publicError(error) {
  const text = String(error?.message ?? error ?? "");
  if (/超时|timeout|timed out/i.test(text))
    return "请求超时，请检查网络或调高时限";
  if (/abort|cancel|取消|停止/i.test(text))
    return "请求已取消，远端结束与费用尚未确认";
  if (/401|403|auth|credential|unauthorized/i.test(text))
    return "模型鉴权失败，请在 App 模型设置中检查";
  if (/429|rate.?limit/i.test(text)) return "模型服务限流，请稍后重试";
  if (/ENOENT/.test(text)) return "路径不存在，请检查文件位置";
  if (/EACCES|EPERM/.test(text)) return "无法读取该位置，请检查访问权限";
  return "操作未完成，请检查配置或查看本地执行状态";
}

const canonical = (value) =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, canonical(value[key])]),
        )
      : value;
const digest = (value) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");
const controlsOf = (env, maxTokens) => ({
  provider: env.provider,
  model: env.model,
  ...(env.requestControls?.reasoningEffort
    ? { reasoningEffort: env.requestControls.reasoningEffort }
    : {}),
  ...(env.requestControls?.temperature !== undefined
    ? { temperature: env.requestControls.temperature }
    : {}),
  maxTokens,
});

export function createHostExecutor(ctx) {
  return {
    async execute(request) {
      const {
        requestId,
        system,
        prompt,
        environment,
        maxOutputTokens,
        signal,
      } = request;
      if (signal?.aborted) throw new Error("请求已取消");
      if (!ctx.llm?.stream) throw new Error("模型服务尚未就绪");
      let config = controlsOf(environment, maxOutputTokens);
      let stream = (options) => ctx.llm.stream(options);
      if (typeof ctx.llm.prepareCall === "function") {
        const prepared = await ctx.llm.prepareCall(config, signal);
        // An adapter change must not silently change the frozen request controls.
        if (
          environment.resolvedConfigHash &&
          digest(prepared.config) !== environment.resolvedConfigHash
        ) {
          throw new Error("模型默认参数已改变，请重新冻结计划");
        }
        stream = (options) => prepared.stream(options);
      }
      let text = "";
      let usage;
      let finishReason = "missing-finish";
      const toolCalls = [];
      let failure;
      try {
        for await (const chunk of stream({
          ...config,
          system,
          messages: [
            { role: "user", content: [{ type: "text", text: prompt }] },
          ],
          tools: [],
          sessionId: requestId,
          signal,
        })) {
          if (chunk.type === "text-delta" && typeof chunk.text === "string") {
            text += chunk.text;
            if (text.length > 262144) throw new Error("输出超过本次接收上限");
          } else if (chunk.type === "usage") {
            // DSH usage chunks represent the latest cumulative provider report.
            const raw = chunk.usage;
            if (
              raw &&
              Number.isFinite(raw.inputTokens) &&
              raw.inputTokens >= 0 &&
              Number.isFinite(raw.outputTokens) &&
              raw.outputTokens >= 0
            ) {
              usage = Object.fromEntries(
                Object.entries(raw).filter(
                  ([key, value]) =>
                    [
                      "inputTokens",
                      "outputTokens",
                      "totalTokens",
                      "cacheReadTokens",
                      "cacheWriteTokens",
                      "reasoningTokens",
                    ].includes(key) &&
                    Number.isFinite(value) &&
                    value >= 0,
                ),
              );
            }
          } else if (
            chunk.type === "block-end" &&
            chunk.block?.type === "tool-call"
          ) {
            toolCalls.push({
              name: String(chunk.block.name ?? "").slice(0, 120),
            });
          } else if (chunk.type === "finish") {
            finishReason = chunk.reason?.kind ?? "missing-finish";
            if (finishReason === "error" || finishReason === "aborted") {
              failure = {
                code: String(chunk.reason?.failure?.code ?? finishReason)
                  .replace(/[^A-Za-z0-9_-]/g, "")
                  .slice(0, 64),
                message: publicError(chunk.reason?.failure),
              };
            }
          }
        }
      } catch (error) {
        finishReason = signal?.aborted ? "aborted" : "error";
        failure = { code: finishReason, message: publicError(error) };
      }
      return {
        text,
        ...(usage ? { usage } : {}),
        finishReason,
        toolCalls,
        ...(failure ? { error: failure } : {}),
        providerMetadata: {
          requestId,
          adapter: "dsh-llm-text-v1",
          toolExecution: "disabled",
          requestConfig: config,
        },
      };
    },
  };
}

export async function snapshotEnvironment(
  ctx,
  selection,
  maxOutputTokens,
  hostVersion = "unknown",
) {
  const config = controlsOf(selection, maxOutputTokens);
  const resolved =
    typeof ctx.llm.resolveCallConfig === "function"
      ? await ctx.llm.resolveCallConfig(config)
      : config;
  return {
    provider: selection.provider,
    model: selection.model,
    adapter: "dsh-llm-text-v1",
    hostVersion,
    requestControls: {
      ...(resolved.reasoningEffort
        ? { reasoningEffort: resolved.reasoningEffort }
        : {}),
      ...(resolved.temperature !== undefined
        ? { temperature: resolved.temperature }
        : {}),
    },
    resolvedConfigHash:
      typeof ctx.llm.prepareCall === "function" ? digest(resolved) : null,
    tools: [],
    isolation: "fresh-request-no-tools-no-history",
    automaticRetries: 0,
    limitations: [
      "不加载聊天历史、长期记忆或其他 Skill",
      "没有操作系统沙箱；未知脚本未执行",
      "网络缓存、网关内部重试和服务端变更不可控",
      "上游取消与计费未必可确认",
    ],
  };
}
