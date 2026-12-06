import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const quote = String.fromCharCode(39);
const readText = (name) => readFile(new URL(name, root), 'utf8');

function translationKeys(source) {
  const keys = [];
  const marker = 't(' + quote;
  let at = source.indexOf(marker);
  while (at >= 0) {
    const closing = source.indexOf(quote, at + marker.length);
    const previous = at > 0 ? source[at - 1] : ' ';
    if (closing > at && source[closing + 1] === ')' && !/[A-Za-z0-9_$.]/.test(previous)) {
      keys.push(source.slice(at + marker.length, closing));
    }
    at = source.indexOf(marker, at + 1);
  }
  return keys;
}

function remoteCalls(source) {
  const calls = [];
  const marker = 'call(' + quote;
  const separator = quote + ', ' + quote;
  let at = source.indexOf(marker);
  while (at >= 0) {
    const serviceStart = at + marker.length;
    const serviceEnd = source.indexOf(quote, serviceStart);
    if (source.slice(serviceEnd, serviceEnd + separator.length) === separator) {
      const methodStart = serviceEnd + separator.length;
      const methodEnd = source.indexOf(quote, methodStart);
      calls.push([source.slice(serviceStart, serviceEnd), source.slice(methodStart, methodEnd)]);
    }
    at = source.indexOf(marker, at + 1);
  }
  return calls;
}

test('client.js registers the Plugins tab through the DSH module loader', async () => {
  const code = await readText('client.js');
  let descriptor = null;
  new Function('window', code)({
    __ModuleLoader__: {
      load(value) {
        descriptor = value;
      },
    },
  });
  assert.equal(descriptor.id, '@local/dafeiyu-market-governance');
  const fakeReact = {
    createElement: () => null,
    Fragment: 'Fragment',
    useState: (initial) => [initial, () => {}],
    useEffect: () => {},
    useRef: (initial) => ({ current: initial }),
  };
  const mod = descriptor.factory((name) => {
    if (name === 'react') return fakeReact;
    throw new Error('unexpected module ' + name);
  });
  assert.deepEqual(mod.inject, ['slots', 'locale', 'remote', 'remote.pluginManager']);
  assert.equal(typeof mod.apply, 'function');
  const registrations = [];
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
        registrations.push({ name, value: fn() });
        return () => {};
      },
      register: (options, component) => ({ options, component }),
    },
  });
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0].name, 'plugins.tab');
  const { options, component } = registrations[0].value;
  assert.equal(options.name, 'plugins.tab');
  assert.equal(options.id, 'dafeiyu-market-governance');
  assert.equal(typeof options.label, 'function');
  assert.equal(typeof component, 'function');
});

test('every translation key used by the Client exists in both dictionaries', async () => {
  const source = await readText('client-source.js');
  const zh = JSON.parse(await readText('locale/zh.json')).strings;
  const en = JSON.parse(await readText('locale/en.json')).strings;
  const computed = ['tab_overview', 'tab_market', 'tab_installed', 'tab_skills', 'tab_gaps', 'source_dshopen', 'source_dsh.so', 'source_awesome', 'ready', 'blocked', 'unknown'];
  const keys = [...new Set([...translationKeys(source), ...computed])];
  assert.ok(keys.length > 80, 'expected many translation keys');
  assert.deepEqual(keys.filter((key) => !(key in zh) || !(key in en)), []);
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
});

test('Host Remote calls use the documented DSH 0.2.2 method names', async () => {
  const source = await readText('client-source.js');
  const documented = {
    pluginManager: ['cancelInstall', 'inspect', 'installBundle', 'listBundles', 'listPlugins', 'listVersionExemptions', 'listVersions', 'readBundleDetail', 'registries', 'removeBundle', 'setBundleEnabled', 'setPluginEnabled', 'setVersionExemption', 'updateBundle', 'waitForInstall'],
    pluginMarket: ['listIndexes', 'readEntryDetail', 'search', 'setIndexes'],
  };
  const calls = remoteCalls(source);
  assert.ok(calls.length >= 8, 'expected the Client to call the Host Remotes');
  for (const [service, method] of calls) {
    assert.ok(documented[service] !== undefined && documented[service].includes(method), service + '.' + method + ' is not a documented Remote method');
  }
  assert.equal(source.includes('dsh-client-ui-primitives'), false);
});
