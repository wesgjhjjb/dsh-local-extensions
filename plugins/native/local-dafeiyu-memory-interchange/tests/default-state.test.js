// The plugin must not guess a mapping. Before the user picks a field, the
// mapping is empty, every target counts as unmapped, and the dry run shows the
// original content untouched with provenance intact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createState, summarize } from '../lib/index.js'
import { inventoryFile, planDryRun, applyMapping, TARGET_FIELDS } from '../lib/inventory-core.js'

const jsonl = '{"id":"a","content":"甲","created_at":"2026-01-01T00:00:00Z"}\n'

test('a fresh state has no mapping at all', () => {
  const state = createState()
  assert.deepEqual(state.mapping, {}, 'default mapping must be empty, not a guess')
  assert.deepEqual(state.inventory, [])
  assert.equal(state.plan, null)
})

test('with no mapping, every target is unmapped and nothing is rewritten', () => {
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const plan = planDryRun({ inventory, mapping: {} })
  const mapped = applyMapping({ inventory, mapping: {} })

  assert.deepEqual(plan.mapping, {})
  assert.equal(plan.mapping_effect.applied, 0)
  assert.equal(plan.mapping_effect.changed, 0)
  assert.equal(mapped.rows.length, 1)
  // Original content and provenance survive untouched.
  assert.equal(mapped.rows[0].content, '甲')
  assert.equal(mapped.rows[0].source_record_id, 'a')
  assert.match(mapped.rows[0].content_sha256, /^[0-9a-f]{64}$/)
  assert.match(mapped.rows[0].raw_record_sha256, /^[0-9a-f]{64}$/)
  // Every target still counts as unmapped for this row.
  assert.deepEqual(mapped.rows[0].unmapped_fields, [...TARGET_FIELDS])
})

test('the panel summary starts at zero changed cells', () => {
  const state = createState()
  const summary = summarize(state)
  assert.equal(summary.changed, 0)
  assert.equal(summary.collisions, 0)
  assert.equal(summary.files, 0)
})

test('suggestions, if any, must not be applied as a mapping', () => {
  // Suggestions may be shown, but they are never the mapping itself: with an
  // empty mapping the output keeps source content and reports unmapped targets.
  const inventory = [inventoryFile({ name: 'x.jsonl', text: jsonl, location: 'x.jsonl' })]
  const state = createState()
  assert.deepEqual(state.mapping, {})
  const plan = planDryRun({ inventory, mapping: state.mapping })
  assert.equal(plan.counts.records, 1)
  assert.deepEqual(plan.unmapped_mapping, [])
  assert.equal(plan.mapping_effect.applied, 0)
})
