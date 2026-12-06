// The mapping must change the output deterministically, without inferring
// anything: a target field is only filled from the source field the user named.
import test from 'node:test'
import assert from 'node:assert/strict'
import { inventoryFile, planDryRun, applyMapping, MAPPING_VERSION } from '../lib/inventory-core.js'
import { buildRunArtifacts } from '../lib/plan-store.js'

const jsonl = '{"id":"a","content":"甲","created_at":"2026-01-01T00:00:00Z"}\n{"id":"b","body":"乙","date":"2026-02-02"}\n'

test('applyMapping fills only the target fields the user named', () => {
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const mapping = { content: 'content', id: 'id', created_at: 'created_at' }
  const plan = planDryRun({ inventory, mapping, now: '2026-12-03T00:00:00+08:00' })
  const mapped = applyMapping({ inventory, mapping })
  assert.equal(mapped.rows.length, 2)
  assert.equal(mapped.rows[0].content, '甲')
  assert.equal(mapped.rows[0].created_at, '2026-01-01T00:00:00Z')
  // The second record has no content field, so content stays empty: nothing is
  // pulled from body because the user did not map it.
  assert.equal(mapped.rows[1].content, '')
  assert.equal(mapped.rows[1].unmapped_fields.includes('content'), true)
})

test('mapping a non-existent source field is reported, not silently ignored', () => {
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const mapping = { content: 'nope', id: 'id' }
  const plan = planDryRun({ inventory, mapping })
  const mapped = applyMapping({ inventory, mapping })
  assert.equal(mapped.problems.some((problem) => problem.reason.includes('nope')), true)
  assert.equal(mapped.rows.length, 2)
})

test('two targets cannot take the same source field without a collision report', () => {
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const mapping = { content: 'body', text: 'body' }
  const plan = planDryRun({ inventory, mapping })
  const mapped = applyMapping({ inventory, mapping })
  assert.equal(mapped.collisions.length, 1)
  assert.equal(mapped.collisions[0].source_field, 'body')
  assert.deepEqual(mapped.collisions[0].targets.sort(), ['content', 'text'])
})

test('target fields outside the whitelist are refused, not written', () => {
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const mapping = { evil: 'id' }
  const plan = planDryRun({ inventory, mapping })
  const mapped = applyMapping({ inventory, mapping })
  assert.equal(mapped.refused.some((entry) => entry.target === 'evil'), true)
  assert.equal(Object.hasOwn(mapped.rows[0], 'evil'), false)
})

test('provenance survives mapping: source id, file, hashes and mapping version', () => {
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const mapping = { content: 'content', id: 'id' }
  const plan = planDryRun({ inventory, mapping })
  const mapped = applyMapping({ inventory, mapping })
  const row = mapped.rows[0]
  assert.equal(row.source_record_id, 'a')
  assert.equal(row.source_file, 'x.jsonl')
  assert.match(row.content_sha256, /^[0-9a-f]{64}$/)
  assert.match(row.raw_record_sha256, /^[0-9a-f]{64}$/)
  assert.equal(row.mapping_version, MAPPING_VERSION)
  assert.deepEqual(row.mapping, { content: 'content', id: 'id' })
})

test('the written JSONL is the mapped output, and the source string never changes', () => {
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const mapping = { content: 'body', id: 'id', created_at: 'date' }
  const plan = planDryRun({ inventory, mapping, now: '2026-12-03T00:00:00+08:00' })
  const mapped = applyMapping({ inventory, mapping })
  const artifacts = buildRunArtifacts({ inventory, plan, mapping, mapped, now: '2026-12-03T00:00:00+08:00' })
  const rows = artifacts.files.find((file) => file.name === 'migrated.jsonl').text.trim().split('\n').map((line) => JSON.parse(line))
  // content is mapped from body: record a has no body, so its content becomes
  // empty. Falling back to the auto-detected content column would be an
  // inference the user did not ask for.
  assert.equal(rows[0].content, '')
  assert.equal(rows[0].unmapped_fields.includes('content'), true)
  assert.equal(rows[1].content, '乙')
  assert.equal(rows[1].created_at, '2026-02-02')
  assert.equal(rows[1].source_record_id, 'b')
  assert.equal(artifacts.manifest.mapping_applied, true)
  assert.equal(artifacts.manifest.source_untouched, true)
})

test('dry run reports what mapping would change before anything is written', () => {
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const plan = planDryRun({ inventory, mapping: { content: 'body', id: 'id' }, now: '2026-12-03T00:00:00+08:00' })
  assert.equal(plan.writes_anywhere, false)
  // Two records x two mapped targets = four cells:
  //   a.content 甲 -> '' (missing in source, explicitly emptied)  = changed
  //   a.id      a  -> a                                          = unchanged
  //   b.content 乙 -> 乙                                         = unchanged
  //   b.id      b  -> b                                          = unchanged
  assert.equal(plan.mapping_effect.changed, 1)
  assert.equal(plan.mapping_effect.unchanged, 3)
  assert.equal(plan.mapping_effect.applied, 3)
  assert.equal(plan.mapping_effect.missing, 1)
  assert.deepEqual(plan.mapping_effect.targets.sort(), ['content', 'id'])
})
