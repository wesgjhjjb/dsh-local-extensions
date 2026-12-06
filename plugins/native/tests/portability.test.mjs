import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { kitFile } from '../scripts/kit.cjs'

const runner = fileURLToPath(new URL('../scripts/test.mjs', import.meta.url))
const env = { ...process.env, DSH_GO_PLUGIN_KIT: '/missing-dsh-go-plugin-kit' }

test('pure tests run with an explicitly unavailable kit', () => {
  const result = spawnSync(process.execPath, [runner, 'unit', 'local-dafeiyu-manifest-audit'], { env, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout, /manifest-audit\.test\.js/)
})

test('contract tests fail with actionable kit configuration', () => {
  const result = spawnSync(process.execPath, [runner, 'contract', 'local-dafeiyu-manifest-audit'], { env, encoding: 'utf8' })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /DSH_GO_PLUGIN_KIT/)
  assert.match(result.stderr, /lib\/testing\.js/)
})

test('kit resolution respects explicit path, DSH_HOME and user home', () => {
  assert.throws(() => kitFile('lib/testing.js', { DSH_GO_PLUGIN_KIT: '/explicit-kit', DSH_HOME: '/other-home' }, '/user'), /\/explicit-kit\/lib\/testing\.js/)
  assert.throws(() => kitFile('lib/testing.js', { DSH_HOME: '/custom-dsh' }, '/user'), /\/custom-dsh\/skills\/dsh-go-plugin\/kit\/lib\/testing\.js/)
  assert.throws(() => kitFile('lib/testing.js', {}, '/portable-user'), /\/portable-user\/\.dsh\/skills\/dsh-go-plugin\/kit\/lib\/testing\.js/)
  assert.throws(() => kitFile('lib/testing.js', { DSH_GO_PLUGIN_KIT: './relative' }), /absolute paths/)
})

test('checker fails with the same actionable dependency error', () => {
  const checker = fileURLToPath(new URL('../scripts/check.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [checker, '.'], { env, encoding: 'utf8' })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /DSH_GO_PLUGIN_KIT/)
  assert.match(result.stderr, /bin\/check\.mjs/)
})
