import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8');

function loadGuardComponent() {
  let loaded;
  const React = {
    createElement(type, props, children) {
      return { type, props: props ?? {}, children };
    },
    useState(initial) {
      return [initial, () => {}];
    },
  };

  vm.runInNewContext(clientSource, {
    window: { __ModuleLoader__: { load(module) { loaded = module; } } },
  });

  const plugin = loaded.factory((name) => {
    assert.equal(name, 'react');
    return React;
  });
  let component;
  const dictionaries = {};
  plugin.apply({
    effect(register) {
      register();
    },
    locale: {
      register(namespace, values) {
        dictionaries[namespace] = values;
      },
      bind(namespace) {
        return (key) => dictionaries[namespace].en[key];
      },
    },
    slots: {
      inject(slot, register) {
        assert.equal(slot, 'conversation.input.dock');
        register();
      },
      register(definition, entry) {
        assert.equal(definition.id, 'session-guard');
        component = entry;
      },
    },
  });

  return (projections, inputActions = {}) => {
    const wrapper = component({
      useProjection: (key) => projections[key],
      inputActions,
      t: (key) => dictionaries.sessionGuard.en[key],
    });
    return wrapper.type(wrapper.props);
  };
}

test('client renders the long-session warning from the public full-log projection', () => {
  const render = loadGuardComponent();
  const tree = render({ sessionStats: { steps: 80 }, contextPressure: undefined });

  assert.equal(tree.type, 'section');
  const copy = tree.children.find((child) => child?.type === 'div');
  assert.equal(copy.children[0].children, 'Long-session warning');
  assert.equal(copy.children[1].props.role, 'status');
  assert.ok(tree.children.some((child) => child?.type === 'button'));
});

test('client renders the context-pressure warning from the public projection', () => {
  const render = loadGuardComponent();
  const tree = render({ contextPressure: { pressureTokens: 750, contextWindow: 1000 } });

  assert.equal(tree.type, 'section');
  const copy = tree.children.find((child) => child?.type === 'div');
  assert.match(copy.children[1].children, /75%/);
});

test('handoff button inserts a reviewable draft and never submits it', () => {
  const render = loadGuardComponent();
  const selection = { start: 2, end: 2, revision: 1 };
  const calls = [];
  const tree = render({ sessionStats: { steps: 80 } }, {
    captureInsertion() {
      calls.push(['capture']);
      return selection;
    },
    insertText(text, captured) {
      calls.push(['insert', text, captured]);
      return true;
    },
    submit() {
      calls.push(['submit']);
    },
  });
  const button = tree.children.find((child) => child?.type === 'button');
  button.props.onClick();

  assert.deepEqual(calls, [
    ['capture'],
    ['insert', 'Prepare a concise handoff for a fresh DSH session. Preserve the goal, verified facts, decisions, pending work, and relevant workspace paths. State uncertainties. Do not edit files. Return only the handoff so I can review it.', selection],
  ]);
});
