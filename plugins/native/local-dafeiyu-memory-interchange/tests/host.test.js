// Host-side tests: what the bridge will actually do with this plugin.
// The file picker is exercised through the kit's real invoke path, not by
// calling the handler directly, so the effect shape is checked too.
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTestKit } from '../../scripts/kit.cjs'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const kit = loadTestKit()

const plugin = await import('../lib/index.js')
const { PANEL_ID, ACTION_ID, PICK_ACTION } = plugin

const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex')

async function mount(caps) {
  const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname, caps, config: {} })
  plugin.apply(host.ctx)
  return host
}

test('the manifest declares one capsule and one panel, and asks for files', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.name, 'local-dafeiyu-memory-interchange')
  assert.equal(pkg.dshGo.v, 1)
  assert.equal(pkg.dshGo.contributes['composer.actions'].length, 1)
  assert.equal(pkg.dshGo.contributes.panels.length, 1)
  assert.deepEqual(pkg.dshGo.capabilities, ['files'])
  assert.equal(pkg.dshGo.contributes['composer.actions'][0].id, ACTION_ID)
  assert.equal(pkg.dshGo.contributes.panels[0].id, PANEL_ID)
})

test('apply registers the capsule handler and the panel with no manifest errors', async () => {
  const host = await mount({ features: ['files'] })
  const contributions = host.contributions()
  assert.deepEqual(contributions.issues.filter((issue) => issue.severity === 'error'), [])
  const registered = host.registrations()
  assert.ok(registered.panels.includes(PANEL_ID))
  assert.ok(registered.handlers.includes(ACTION_ID))
})

test('the panel renders an empty state and offers the picker only when files are negotiated', async () => {
  const withFiles = await mount({ features: ['files'] })
  const view = await withFiles.view(PANEL_ID, {})
  assert.equal(view.view.type, 'stack')
  const flat = JSON.stringify(view.view)
  assert.match(flat, /选择文件|Pick files/)

  const withoutFiles = await mount({ features: [] })
  const degraded = await withoutFiles.view(PANEL_ID, {})
  // The action row is what disappears; the empty-state sentence is harmless.
  assert.doesNotMatch(JSON.stringify(degraded.view), /"action":"pick"/)
})

test('the picker answers with a bounded pickFile effect that needs a user gesture', async () => {
  const host = await mount({ features: ['files'] })
  const result = await host.invoke(PANEL_ID, { action: 'pick', userGesture: true })
  assert.deepEqual(result.issues.filter((issue) => issue.severity === 'error'), [])
  const effect = result.effects.find((item) => item.type === 'pickFile')
  assert.ok(effect, 'expected a pickFile effect')
  assert.equal(effect.action, PICK_ACTION)
  assert.ok(effect.maxFiles >= 1 && effect.maxFiles <= 4)
  assert.equal(result.issues.length, 0)

  // The picker is a file effect: without an explicit gesture the bridge refuses it.
  const withoutGesture = await host.invoke(PANEL_ID, { action: 'pick' })
  const messages = withoutGesture.issues.map((issue) => issue.message).join(' ')
  assert.match(messages, /user gesture/i)
  assert.equal(withoutGesture.effects.length, 0)
})

test('the capsule opens the panel instead of doing work behind the user back', async () => {
  const host = await mount({ features: ['files'] })
  const result = await host.invoke(ACTION_ID, { scope: {}, locale: 'zh-CN', userGesture: true })
  assert.deepEqual(result.issues.filter((issue) => issue.severity === 'error'), [])
  const open = result.effects.find((item) => item.type === 'open')
  assert.equal(open.page, 'panel:' + PANEL_ID)
})

test('writing without a picked file is refused with a toast, not an empty run', async () => {
  const host = await mount({ features: ['files'] })
  const result = await host.invoke(PANEL_ID, { action: 'write', userGesture: true })
  const toast = result.effects.find((item) => item.type === 'toast')
  assert.ok(toast)
  assert.equal(host.violations.length, 0, JSON.stringify(host.violations))
})

test('view and data stay inside the panel budget', async () => {
  const host = await mount({ features: ['files'] })
  const view = await host.view(PANEL_ID, {})
  assert.ok(view.stats.bytes < 32768, 'bytes ' + view.stats.bytes)
  assert.ok(view.stats.nodes < 120, 'nodes ' + view.stats.nodes)
})
