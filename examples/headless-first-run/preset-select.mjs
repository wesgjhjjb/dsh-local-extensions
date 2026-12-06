// Loaded in both runs. Only selectPreset changes between the two overlays.
export const name = 'first-run-agent-setup';
export const inject = ['agentPresets', 'tools'];

export function apply(ctx, { selectPreset }) {
  ctx.on('agent/created', async ({ agent }) => {
    agent.ctx.tools.restrict({ allow: ['ecosystem_extension_audit_report'] });
    if (selectPreset) await ctx.agentPresets.select(agent, 'audit');
  });
}
