import test from 'node:test'
import assert from 'node:assert/strict'
const plugin = await import('../lib/index.js')

test('redactText masks sk- and gh_ tokens', () => {
  const r = plugin.redactText('use sk-1234567890abcdef1234 and ghp_abcdefghijklmnopqrstuvwxyz1234')
  assert.equal(r.hits, 2)
  assert.ok(!r.output.includes('sk-1234567890abcdef1234'))
  assert.ok(!r.output.includes('ghp_abcdefghijklmnopqrstuvwxyz1234'))
})
