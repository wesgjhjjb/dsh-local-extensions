import test from 'node:test';
import assert from 'node:assert/strict';
import {Context} from '@deepseek-ai/cordis';
import SkillRegistry from '@deepseek-ai/dsh-skill';
import ToolsService from '@deepseek-ai/dsh-tools';
import * as plugin from './index.js';

test('real Host tool registration, execution and plugin disposal', async () => {
  const ctx = new Context();
  ctx.provide('systemPrompt', {tools: () => () => {}});
  ctx.provide('workingDirectory', {ensure: async () => '/tmp'});
  const skills = ctx.plugin(SkillRegistry);
  const tools = ctx.plugin(ToolsService);
  await new Promise(resolve => ctx.inject(['tools', 'skills'], () => resolve()));
  const undo = ctx.skills.register({name: 'registered-skill', description: 'test', content: 'body', source: 'runtime'});
  const fiber = ctx.plugin(plugin);
  await new Promise(resolve => ctx.inject(['ecosystemSkillDiagnostics'], () => resolve()));
  try {
    const definition = ctx.tools.get('ecosystem_skill_diagnostics');
    assert.ok(definition);
    const audit = ctx.tools.get('ecosystem_extension_audit_report');
    assert.ok(audit);
    const result = await audit.execute({directory: '/unconfigured/plugin', skillRoot: '/unconfigured/skills'}, {});
    assert.equal(result.json.status, 'unavailable');
    assert.equal(result.json.skillRuntime.view, 'unavailable');
    assert.equal(JSON.stringify(result).includes('/unconfigured'), false);
    const r = await definition.execute({probeName: 'registered-skill'}, {});
    assert.equal(r.probe.status, 'loadable');
    assert.equal(r.runtimeTotal, 1);
    await fiber.dispose();
    assert.equal(ctx.tools.get('ecosystem_skill_diagnostics'), undefined);
    assert.equal(ctx.tools.get('ecosystem_extension_audit_report'), undefined);
  } finally {
    undo();
    await fiber.dispose();
    await tools.dispose();
    await skills.dispose();
  }
});
