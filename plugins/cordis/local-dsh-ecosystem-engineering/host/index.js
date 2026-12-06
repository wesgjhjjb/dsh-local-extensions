import { diagnoseSkills } from './skill-diagnostics.js';
import { applyAuditTools } from './audit-tools.js';
import { buildExtensionAudit } from './extension-audit.js';
import { applyGitlab } from './gitlab-host.js';

export { Config } from './config.js';
export const name = 'dsh-ecosystem-engineering';
export const inject = ['tools'];

const output = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
};

export async function apply(ctx, config = {}) {
  applyAuditTools(ctx, config);
  const skillParameters = {
    type: 'object',
    properties: {
      roots: { type: 'array', items: { type: 'string' }, maxItems: 16 },
      probeName: { type: 'string', maxLength: 64 },
      offset: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
    },
    additionalProperties: false,
  };
  const diagnose = async (args, exec = {}) => {
    const agent = exec.agent;
    if (!agent) {
      return diagnoseSkills({
        ...args,
        ctx,
        registry: ctx.get('skills') ?? ctx.skills,
        cwd: ctx.get('workingDirectory') ?? ctx.workingDirectory,
      });
    }
    const presets = ctx.get('agentPresets');
    const workingDirectory = presets?.serviceFor(agent, 'workingDirectory') ?? ctx.get('workingDirectory') ?? ctx.workingDirectory;
    if (!workingDirectory?.ensure) throw new Error('Calling Agent workingDirectory service unavailable');
    const cwd = await workingDirectory.ensure(agent, exec.signal);
    const registry = presets?.serviceFor(agent, 'skills');
    const readContext = agent.ctx;
    if (args.roots?.length && !readContext?.get?.('fs')) {
      throw new Error('Agent filesystem service unavailable; no Node fallback permitted');
    }
    const deadline = AbortSignal.timeout(15000);
    const signal = exec.signal ? AbortSignal.any([exec.signal, deadline]) : deadline;
    return diagnoseSkills({ ...args, ctx: readContext, registry, cwd, scope: agent, signal });
  };
  ctx.effect(() => ctx.tools.register({
    name: 'ecosystem_skill_diagnostics',
    description: '读取当前调用Agent的Skill注册表并对照显式目录的官方解析结果；区分可见、用户专用、被覆盖、未纳入和发现不完整。可探测加载但不执行Skill，不返回正文。',
    parameters: skillParameters,
    output,
    execute: diagnose,
  }));
  ctx.provide('ecosystemSkillDiagnostics', { operate: diagnose });

  const auditParameters = {
    type: 'object',
    properties: {
      directory: { type: 'string', minLength: 1, maxLength: 4096 },
      skillRoot: { type: 'string', minLength: 1, maxLength: 4096 },
      probeName: { type: 'string', maxLength: 64 },
    },
    required: ['directory', 'skillRoot'],
    additionalProperties: false,
  };
  ctx.effect(() => ctx.tools.register({
    name: 'ecosystem_extension_audit_report',
    description: '只读汇总已授权插件目录的静态内容指纹与当前调用Agent的Skill运行时可见状态，返回去除绝对路径与正文的JSON/Markdown。静态验货不证明安装或激活；loadable不证明Skill已调用。',
    parameters: auditParameters,
    output,
    execute: (args, exec = {}) => buildExtensionAudit({ ctx, config, args, exec }),
  }));
  await applyGitlab(ctx, config);
}
