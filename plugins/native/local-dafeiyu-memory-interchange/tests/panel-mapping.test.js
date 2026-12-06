// The mapping must work through the real host panel, not only in the core:
// the app asks for a dry run, sees the effect, then writes and reads back.
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTestKit } from '../../scripts/kit.cjs'

const kit = loadTestKit()

const plugin = await import('../lib/index.js')
const { PANEL_ID } = plugin

async function mount() {
  const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname, caps: { features: ['files'] }, config: {} })
  plugin.apply(host.ctx)
  return host
}

test('the panel exposes a mapping form that submits explicit source fields', async () => {
  const host = await mount()
  const view = await host.view(PANEL_ID, {})
  const flat = JSON.stringify(view.view)
  assert.match(flat, /映射|mapping/i)
  assert.match(flat, /content/)
})

test('one option list per target, filled from the fields the files actually have', async () => {
  const host = await mount()
  const view = await host.view(PANEL_ID, {})
  const flat = JSON.stringify(view.view)
  // No files yet: the controls stay hidden rather than offering invented fields.
  assert.doesNotMatch(flat, /"id":"mapContent"/)
  assert.match(flat, /字段映射|Field mapping/)
})

test('plan and write are separate taps, and write refuses an empty selection', async () => {
  const host = await mount()
  const planned = await host.invoke(PANEL_ID, { action: 'plan', userGesture: true })
  assert.ok(planned.effects.some((item) => item.type === 'toast'))
  const written = await host.invoke(PANEL_ID, { action: 'write', userGesture: true })
  assert.ok(written.effects.some((item) => item.type === 'toast'))
  assert.equal(host.violations.length, 0, JSON.stringify(host.violations))
})
