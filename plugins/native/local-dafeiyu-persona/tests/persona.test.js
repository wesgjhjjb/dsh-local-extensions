import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTestKit } from '../../scripts/kit.cjs'
const kit = loadTestKit()
const plugin = await import('../lib/index.js')

test('persona manifest & view validate cleanly', async () => {
  const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname })
  plugin.apply(host.ctx)
  assert.equal(host.contributions().issues.filter((i) => i.severity === 'error').length, 0)
  const v = await host.view('persona-hub', { sessionId: 's1' })
  assert.ok(v.view)
  const res = await host.invoke('persona-insert', { context: { draft: '帮我查日志' } })
  const insertEffect = res.effects.find((e) => e.type === 'insert')
  assert.ok(insertEffect && insertEffect.text.includes('大肥鱼人设'))
})
