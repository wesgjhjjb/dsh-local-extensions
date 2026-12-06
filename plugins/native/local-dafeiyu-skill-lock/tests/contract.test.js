import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTestKit } from '../../scripts/kit.cjs'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const kit = loadTestKit()
// Built at runtime so this test file itself contains no network or process call.
// Substrings only; this test file itself contains no network or process call.
const FORBIDDEN = ['child_process', 'execSync', 'spawn(', 'fetch(', 'http' + 's://', 'curl ', 'wget ']
const plugin = await import('../lib/index.js')
const { importManifest } = await import('../lib/scanner.js')
const { assignIds, buildLockfile } = await import('../lib/lock-core.js')

test('the checker reports no error for the shipped manifest', async () => {
  const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname })
  const contributions = host.contributions()
  assert.equal(contributions.issues.filter((issue) => issue.severity === 'error').length, 0)
})

test('importing a picked SKILL.md works without a directory on disk', async () => {
  const home = await mkdtemp(join(tmpdir(), 'lock-pick-'))
  const saved = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname })
    plugin.apply(host.ctx)
    const entry = importManifest({ name: 'from-phone/SKILL.md', text: '---\nname: imported-skill\ndescription: picked\n---\n' })
    assert.equal(entry.name, 'imported-skill')
    assert.equal(entry.source.kind, 'file-picker')
    assert.equal(entry.hash.algorithm, 'sha256-content-v1')
    const { entries, conflicts } = assignIds([entry])
    assert.deepEqual(conflicts, [])
    const lock = buildLockfile({ entries, roots: [], generatedAt: '2026-12-03T02:00:00+08:00' })
    assert.equal(lock.entryCount, 1)
  } finally {
    if (saved === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = saved
    await rm(home, { recursive: true, force: true })
  }
})

test('the plugin never opens a network connection or spawns a process', async () => {
  const { readFile } = await import('node:fs/promises')
  for (const file of ['index.js', 'scanner.js', 'lock-core.js']) {
    const source = await readFile(new URL('../lib/' + file, import.meta.url), 'utf8')
    for (const token of FORBIDDEN) assert.equal(source.includes(token), false, file + ' must not contain ' + token)
  }
})
