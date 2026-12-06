// Red step for the write layer: the source file must be byte-identical before
// and after a run, and a second run must never land in the first one's folder.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { inventoryFile, planDryRun, applyMapping } from '../lib/inventory-core.js'
import { buildRunArtifacts, pluginDataDirectory, runDirectoryCandidates, verifyRun, writeRun, statOrNull } from '../lib/plan-store.js'

const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex')

async function workspace() {
  const root = await mkdtemp(join(tmpdir(), 'mem-plan-'))
  const source = join(root, 'source')
  await mkdir(source, { recursive: true })
  return { root, source }
}

test('plugin data directory is inside DSH_HOME only', () => {
  assert.equal(pluginDataDirectory({ DSH_HOME: '/x' }, '/home/u'), '/x/dsh-go/plugin-data/local-dafeiyu-memory-interchange')
  assert.equal(pluginDataDirectory({}, '/home/u'), '/home/u/.dsh/dsh-go/plugin-data/local-dafeiyu-memory-interchange')
  assert.equal(pluginDataDirectory({ DSH_HOME: '  ' }, '/home/u'), '/home/u/.dsh/dsh-go/plugin-data/local-dafeiyu-memory-interchange')
})

test('a run writes JSONL into plugin data and leaves the source file byte-identical', async () => {
  const { root, source } = await workspace()
  try {
    const sourcePath = join(source, 'export.jsonl')
    const original = '{"id":"a","content":"甲"}\n{"id":"b","content":"乙"}\n'
    await writeFile(sourcePath, original, 'utf8')
    const before = sha(await readFile(sourcePath, 'utf8'))

    const text = await readFile(sourcePath, 'utf8')
    const inventory = [inventoryFile({ name: 'export.jsonl', text, location: sourcePath })]
    const mapping = { content: 'content', id: 'id' }
    const plan = planDryRun({ inventory, mapping, now: '2026-12-03T00:00:00+08:00' })
    const mapped = applyMapping({ inventory, mapping })
    const artifacts = buildRunArtifacts({ inventory, plan, mapping, mapped, now: '2026-12-03T00:00:00+08:00' })
    const dataDir = pluginDataDirectory({ DSH_HOME: join(root, 'home') }, root)
    const written = await writeRun({ root: dataDir, artifacts })

    const after = sha(await readFile(sourcePath, 'utf8'))
    assert.equal(after, before, 'the source file must not change')
    assert.equal(plan.writes_source, false)
    assert.equal(artifacts.manifest.source_untouched, true)

    const jsonl = await readFile(join(written.dir, 'migrated.jsonl'), 'utf8')
    const rows = jsonl.trim().split('\n').map((line) => JSON.parse(line))
    assert.equal(rows.length, 2)
    assert.equal(rows[0].content, '甲')
    assert.equal(rows[0].source_file, sourcePath)
    assert.match(rows[0].content_sha256, /^[0-9a-f]{64}$/)
    assert.equal(rows[0].mapping_version, 'dafeiyu-memory-plan/1')

    const manifest = JSON.parse(await readFile(join(written.dir, 'migration-manifest.json'), 'utf8'))
    assert.equal(manifest.sources[0].file_sha256, before)

    const verified = await verifyRun({ dir: written.dir, artifacts })
    assert.equal(verified.ok, true, verified.problems.join('; '))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('run names are sequential candidates, and a taken name is skipped instead of reused', async () => {
  const { root } = await workspace()
  try {
    const date = new Date(2026, 11, 3, 0, 0, 0)
    const candidates = runDirectoryCandidates(root, date)
    assert.equal(new Set(candidates).size, candidates.length)
    assert.equal(candidates[0].endsWith('20261203-000000'), true)
    assert.equal(candidates[1].endsWith('20261203-000000-1'), true)

    const artifacts = { files: [{ name: 'migrated.jsonl', text: '{"a":1}\n' }] }
    const dataDir = join(root, 'data')
    const first = await writeRun({ root: dataDir, artifacts, now: date })
    const second = await writeRun({ root: dataDir, artifacts, now: date })
    assert.notEqual(first.dir, second.dir)
    assert.equal((await readdir(join(dataDir, 'runs'))).length, 2)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('writing never overwrites an existing run file', async () => {
  const { root } = await workspace()
  try {
    const dataDir = join(root, 'data')
    const now = new Date('2026-12-03T00:00:00+08:00')
    const artifacts = { files: [{ name: 'migrated.jsonl', text: '{"a":1}\n' }] }
    const first = await writeRun({ root: dataDir, artifacts, now })
    assert.equal((await statOrNull(join(first.dir, 'migrated.jsonl'))) !== null, true)
    await assert.rejects(writeFile(join(first.dir, 'migrated.jsonl'), '{"b":2}\n', { encoding: 'utf8', flag: 'wx' }))
    assert.equal(await readFile(join(first.dir, 'migrated.jsonl'), 'utf8'), '{"a":1}\n')
    const second = await writeRun({ root: dataDir, artifacts, now })
    assert.notEqual(second.dir, first.dir)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('an unmapped record is still written, with its status', async () => {
  const { root } = await workspace()
  try {
    const inventory = [inventoryFile({ name: 'n.jsonl', text: '{"id":"only-id"}\n', location: 'n.jsonl' })]
    const mapping = { content: null }
    const plan = planDryRun({ inventory, mapping })
    assert.equal(plan.counts.unmapped, 1)
    assert.deepEqual(plan.unmapped_mapping, ['content'])
    const mapped = applyMapping({ inventory, mapping })
    const artifacts = buildRunArtifacts({ inventory, plan, mapping, mapped })
    const rows = artifacts.files.find((file) => file.name === 'migrated.jsonl').text.trim().split('\n').map((line) => JSON.parse(line))
    assert.equal(rows.length, 1)
    assert.equal(rows[0].status, 'unmapped')
    assert.equal(rows[0].id, 'only-id')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
