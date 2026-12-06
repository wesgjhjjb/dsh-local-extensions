// Red step: the pure core is the seam the panel and node:test both go through.
// These cases pin the rules the task cares about: no semantic guessing, no
// silent merge of same-meaning fields, provenance and hashes preserved.
import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyFile, parseExport, inventoryFile, planDryRun, MAPPING_VERSION } from '../lib/inventory-core.js'

const md = [
  '---',
  'id: m-001',
  'created_at: 2026-01-02T03:04:05Z',
  'tags: a,b',
  '---',
  '',
  '# 第一条',
  '',
  '正文内容。',
  '',
  '## 第二条',
  '',
  '另一段。',
  '',
].join('\n')

test('classifyFile recognises markdown, json and jsonl by content, not by name', () => {
  assert.equal(classifyFile({ name: '像是json.md', text: md }), 'markdown')
  assert.equal(classifyFile({ name: 'mem.md', text: '{"records":[{"id":"1"}]}' }), 'json')
  assert.equal(classifyFile({ name: 'x.json', text: '{"id":"1"}\n{"id":"2"}\n' }), 'jsonl')
  assert.equal(classifyFile({ name: 'broken.json', text: '{not json,' }), 'unknown')
  assert.equal(classifyFile({ name: 'empty.jsonl', text: '   \n\n' }), 'empty')
})

test('json records keep their original fields, raw hash and source path', () => {
  const parsed = parseExport({ name: 'export.json', text: '{"records":[{"id":"r1","content":"甲"},{"id":"r2","content":"乙"}]}', location: 'export.json' })
  assert.equal(parsed.format, 'json')
  assert.equal(parsed.records.length, 2)
  const first = parsed.records[0]
  assert.equal(first.source_record_id, 'r1')
  assert.equal(first.source_file, 'export.json')
  assert.equal(first.content, '甲')
  assert.match(first.raw_record_sha256, /^[0-9a-f]{64}$/)
  assert.equal(first.status, 'mapped')
})

test('same-meaning fields are reported as candidates, never merged', () => {
  const parsed = parseExport({ name: 'a.json', text: '{"records":[{"id":"1","text":"一样","body":"一样"}]}', location: 'a.json' })
  const record = parsed.records[0]
  assert.equal(record.content_field, 'text')
  assert.deepEqual(record.other_text_fields, ['body'])
  // One source object stays one record: ambiguity is reported, never collapsed.
  assert.equal(parsed.records.length, 1)
  assert.equal(record.status, 'candidate')
})

test('identical content under different ids stays two records', () => {
  const parsed = parseExport({ name: 'b.jsonl', text: '{"id":"1","content":"同"}\n{"id":"2","content":"同"}\n', location: 'b.jsonl' })
  assert.equal(parsed.records.length, 2)
  assert.equal(parseExport({ name: 'b.jsonl', text: '{"id":"1","content":"同"}\n{"id":"2","content":"同"}\n', location: 'b.jsonl' }).duplicate_candidates.length, 1)
})

test('same id with different content becomes a conflict, both kept', () => {
  const text = '{"id":"dup","content":"甲"}\n{"id":"dup","content":"乙"}\n'
  const parsed = parseExport({ name: 'c.jsonl', text, location: 'c.jsonl' })
  assert.equal(parsed.records.length, 2)
  assert.equal(parsed.records.every((record) => record.status === 'conflict'), true)
  assert.equal(parsed.conflicts.length, 1)
})

test('markdown without frontmatter keeps an unknown id instead of inventing one', () => {
  const parsed = parseExport({ name: 'plain.md', text: '# 只有标题\n\n正文\n', location: 'plain.md' })
  assert.equal(parsed.format, 'markdown')
  assert.equal(parsed.records.length, 1)
  assert.equal(parsed.records[0].source_record_id, null)
  assert.equal(parsed.records[0].id_kind, 'unknown')
  assert.match(parsed.records[0].content_sha256, /^[0-9a-f]{64}$/)
})

test('broken json is reported invalid, not guessed', () => {
  const parsed = parseExport({ name: 'bad.json', text: '{"records": [{"id": ', location: 'bad.json' })
  assert.equal(parsed.format, 'unknown')
  assert.equal(parsed.records.length, 0)
  assert.equal(parsed.errors.length, 1)
  assert.match(parsed.errors[0].reason, /JSON/)
})

test('dry run counts mapped, candidate, conflict, invalid and unmapped separately', () => {
  const files = [
    { name: 'a.json', text: '{"records":[{"id":"1","content":"甲"}]}', location: 'a.json' },
    { name: 'b.jsonl', text: '{"id":"dup","content":"乙"}\n{"id":"dup","content":"丙"}\n', location: 'b.jsonl' },
    { name: 'bad.json', text: '{oops', location: 'bad.json' },
  ]
  const inventory = files.map(inventoryFile)
  const plan = planDryRun({ inventory, mapping: { content: 'content', id: 'id' }, now: '2026-12-03T00:00:00+08:00' })
  assert.equal(plan.mapping_version, MAPPING_VERSION)
  assert.equal(plan.counts.records, 3)
  assert.equal(plan.counts.conflict, 2)
  assert.equal(plan.counts.invalid, 1)
  assert.equal(plan.counts.mapped, 1)
  assert.equal(plan.writes_source, false)
})
