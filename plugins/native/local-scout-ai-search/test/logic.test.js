import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSources, makeNotesExport, providers, toggleSaved } from '../lib/index.js'

test('buildSources creates four encoded provider links', () => {
  const sources = buildSources('AI & evidence')
  assert.equal(sources.length, 4)
  assert.deepEqual(sources.map((s) => s.id), providers.map((p) => p.id))
  assert.match(sources[0].url, /AI%20%26%20evidence/)
})

test('empty queries do not create sources', () => assert.deepEqual(buildSources('  '), []))

test('toggleSaved is immutable and targets one source', () => {
  const original = buildSources('query')
  const updated = toggleSaved(original, 'news')
  assert.equal(original[1].saved, false)
  assert.equal(updated[1].saved, true)
  assert.equal(updated[0].saved, false)
})

test('makeNotesExport includes notes and saved links only', () => {
  const saved = toggleSaved(buildSources('query'), 'academic')
  const text = makeNotesExport('query', 'verify this', saved)
  assert.match(text, /verify this/)
  assert.match(text, /scholar.google.com/)
  assert.doesNotMatch(text, /news.google.com/)
})
