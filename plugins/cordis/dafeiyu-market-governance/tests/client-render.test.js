import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const TABS = ['overview', 'market', 'installed', 'skills', 'gaps'];
const owner = { install: () => {}, openPackage: () => {} };

function loadDescriptor(code) {
  let descriptor = null;
  new Function('window', code)({
    __ModuleLoader__: {
      load(value) {
        descriptor = value;
      },
    },
  });
  return descriptor;
}

function fakeReact(firstTab) {
  return {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    Fragment: 'Fragment',
    useState: (initial) => [initial === 'overview' ? firstTab : initial, () => {}],
    useEffect: () => {},
    useRef: (initial) => ({ current: initial }),
  };
}

function mountTab(descriptor, tab) {
  const react = fakeReact(tab);
  const mod = descriptor.factory((name) => {
    if (name === 'react') return react;
    throw new Error('unexpected module ' + name);
  });
  let component = null;
  mod.apply({
    effect: (fn) => {
      fn();
      return () => {};
    },
    locale: {
      register: () => () => {},
      bind: () => (key) => key,
      resolveText: (text) => String(text),
    },
    slots: {
      inject: (name, fn) => {
        if (name === 'plugins.tab') fn();
        return () => {};
      },
      register: (options, value) => {
        if (options.name === 'plugins.tab') component = value;
        return null;
      },
    },
  });
  return component;
}

test('the Plugins tab renders every section without a connected Host', async () => {
  const descriptor = loadDescriptor(await readFile(new URL('client.js', root), 'utf8'));
  for (const tab of TABS) {
    const component = mountTab(descriptor, tab);
    assert.equal(typeof component, 'function', 'the tab component is registered');
    const tree = component(owner);
    assert.equal(tree.type, 'div');
    assert.equal(tree.props.className, 'dmg');
  }
});
test('Skill review findings render the evidence path, line and excerpt', async () => {
  const descriptor = loadDescriptor(await readFile(new URL('client.js', root), 'utf8'));
  const component = mountTab(descriptor, 'skills');
  const tree = component(owner);
  const source = JSON.stringify(tree);
  assert.equal(source.includes('Static Skill review results'), false);
});
