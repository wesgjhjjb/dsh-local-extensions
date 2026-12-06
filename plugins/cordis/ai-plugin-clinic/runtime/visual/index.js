import { homedir } from 'node:os';
import { resolve, join } from 'node:path';
import { createClinic } from './clinic.js';
import { collectSources } from './host-sources.js';
import { scanInventory } from './scanner/index.js';
import { sanitize } from './privacy.js';
import { resultView, resultText } from './presentation.js';
import { operationSchema } from './operations.js';
import { readOperation } from './http.js';

export const name = 'ai-plugin-clinic';
export const inject = ['tools', 'connection', 'pluginManager', 'commands'];
export const parameters = operationSchema;

export { readOperation };
export async function apply(ctx, config = {}) {
  const profile = String(
    ctx.get('profileContext')?.name ?? process.env.DSH_PROFILE ?? 'unknown',
  ).replace(/[^a-zA-Z0-9_-]/g, '_');
  const directory = resolve(
    config.stateDirectory ??
      join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'data', 'ai-plugin-clinic', profile),
  );
  const clinic = await createClinic({
    directory,
    collect: ({ signal }) => collectSources({ ctx, config, signal }),
    scan: scanInventory,
  });
  ctx.effect(() => () => clinic.close());
  ctx.provide('aiPluginClinic', { operate: clinic.operate });
  ctx.effect(() =>
    ctx.connection.fetch.register({
      path: '/api/ai-plugin-clinic',
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        try {
          const value = await clinic.operate(await readOperation(request));
          return Response.json({ ok: true, value }, { headers: { 'cache-control': 'no-store' } });
        } catch (error) {
          return Response.json(
            {
              ok: false,
              error: { code: 'clinic/operation-failed', message: sanitize(error.message) },
            },
            { status: 400, headers: { 'cache-control': 'no-store' } },
          );
        }
      },
    }),
  );
  ctx.effect(() =>
    ctx.tools.register({
      name: 'plugin_clinic',
      deferLoading: true,
      description:
        'AI 插件急诊室：启动/停止本地只读扫描，分页查插件和 Skill、问题证据、建议、历史与脱敏报告。start 返回任务 ID，用 status 查询进度；issues/objects 分页；issue 按 ID 读取详情。不会运行被检代码、联网、调用付费模型或修改插件；diagnose 仅给静态候选验证计划。',
      parameters,
      output: {
        schema: { type: 'object', additionalProperties: true },
        render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
        presentationMeta: (args, value) => ({ 'dsh-go/view': resultView(args, value) }),
      },
      async execute(args) {
        return clinic.operate(args);
      },
    }),
  );
  ctx.effect(() =>
    ctx.commands.register({
      name: 'clinic',
      description: 'AI 插件急诊室：scan 扫描、status 状态，或传入 JSON 操作。',
      input: { hint: 'scan | status | {"action":"issues"}' },
      recordInput: false,
      async handler({ rawInput }) {
        try {
          const input = rawInput.trim();
          const args = input.startsWith('{')
            ? JSON.parse(input)
            : { action: input === 'scan' ? 'start' : input || 'status' };
          const value = await clinic.operate(args);
          return { kind: 'success', text: resultText(args, value) };
        } catch (e) {
          return { kind: 'error', text: sanitize(e.message) };
        }
      },
    }),
  );
}
