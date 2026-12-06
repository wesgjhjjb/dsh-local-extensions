import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTestKit } from '../../scripts/kit.cjs'
import * as plugin from '../lib/index.js'

const kit = loadTestKit()

test('manifest & panel validate cleanly', async () => {
  const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname })
  plugin.apply(host.ctx)
  assert.equal(host.contributions().issues.filter((i) => i.severity === 'error').length, 0)
  const v = await host.view('overhead-audit', { sessionId: 's1' })
  assert.ok(v.view)
})
