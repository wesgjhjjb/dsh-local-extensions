import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apply, parameters } from '../index.js';

function createHost(directory) {
  const tools = new Map();
  const commands = new Map();
  const routes = new Map();
  const cleanups = [];
  const provided = new Map();

  const ctx = {
    get(name) {
      if (name === 'profileContext') return { name: 'test-profile', dir: directory };
      if (name === 'pluginManager') return null;
      if (name === 'workspaceRegistry') return { list: () => [] };
      return undefined;
    },
    effect(register) {
      const cleanup = register();
      if (typeof cleanup === 'function') cleanups.push(cleanup);
      return cleanup;
    },
    provide(name, value) {
      provided.set(name, value);
    },
    tools: {
      register(definition) {
        tools.set(definition.name, definition);
        return () => tools.delete(definition.name);
      },
    },
    commands: {
      register(definition) {
        commands.set(definition.name, definition);
        return () => commands.delete(definition.name);
      },
    },
    connection: {
      fetch: {
        register(definition) {
          routes.set(definition.path, definition);
          return () => routes.delete(definition.path);
        },
      },
    },
  };

  return {
    ctx,
    tools,
    commands,
    routes,
    cleanups,
    provided,
    async close() {
      for (const cleanup of cleanups.reverse()) await cleanup();
    },
  };
}

test('Cordis tool, HTTP and command entry points share the clinic operation contract', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'clinic-host-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const host = createHost(directory);
  await apply(host.ctx, { stateDirectory: join(directory, 'state') });

  const tool = host.tools.get('plugin_clinic');
  const command = host.commands.get('clinic');
  const route = host.routes.get('/api/ai-plugin-clinic');
  assert.ok(tool);
  assert.ok(command);
  assert.ok(route);
  assert.equal(tool.parameters, parameters);

  const [toolResult, commandResult, httpResponse] = await Promise.all([
    tool.execute({ action: 'capabilities' }),
    command.handler({ rawInput: 'status' }),
    route.fetch(
      new Request('http://localhost/api/ai-plugin-clinic', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'capabilities' }),
      }),
    ),
  ]);

  assert.equal(toolResult.staticScan, true);
  assert.equal(commandResult.kind, 'success');
  assert.match(commandResult.text, /还没有检查记录/);
  assert.equal(httpResponse.headers.get('cache-control'), 'no-store');
  assert.equal((await httpResponse.json()).value.staticScan, true);
  assert.equal(host.provided.get('aiPluginClinic').operate !== undefined, true);

  await host.close();
  assert.equal(host.tools.size, 0);
  assert.equal(host.commands.size, 0);
  assert.equal(host.routes.size, 0);
  await assert.rejects(() => tool.execute({ action: 'start' }), /插件已停止/);
});

test('HTTP reports invalid operations through the same clinic validator', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'clinic-host-invalid-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const host = createHost(directory);
  await apply(host.ctx, { stateDirectory: join(directory, 'state') });
  const route = host.routes.get('/api/ai-plugin-clinic');

  const response = await route.fetch(
    new Request('http://localhost/api/ai-plugin-clinic', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'issues', unexpected: true }),
    }),
  );

  assert.equal(response.status, 400);
  assert.match((await response.json()).error.message, /不支持的参数/);
  await host.close();
});
