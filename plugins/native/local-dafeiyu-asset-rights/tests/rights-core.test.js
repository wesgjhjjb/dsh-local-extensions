import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyFile, layerOf, detectLicenses, detectRestrictions, buildRecord, buildManifest, validateManifest, toJsonl, summarize, hashBytes, looksSubstantive } from '../lib/rights-core.js'

const MIT = 'MIT License\n\nCopyright (c) 2026 Someone\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software.'
const APACHE = 'Apache License, Version 2.0\n\nLicensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the License.'
const CC_BY_NC = 'Creative Commons Attribution-NonCommercial 4.0 International\n\nYou may not use the material for commercial purposes. Attribution required.'

test('file names map to an evidence kind and a licence layer', () => {
  assert.equal(classifyFile('pkg/LICENSE'), 'license')
  assert.equal(classifyFile('pkg/LICENSE-MIT.txt'), 'license')
  assert.equal(classifyFile('NOTICE'), 'notice')
  assert.equal(classifyFile('README.md'), 'readme')
  assert.equal(classifyFile('THIRD-PARTY.md'), 'credits')
  assert.equal(classifyFile('package.json'), 'manifest')
  assert.equal(classifyFile('assets/whale.png'), 'image')
  assert.equal(classifyFile('random.txt'), 'other')
  assert.equal(layerOf('license'), 'code-or-package')
  assert.equal(layerOf('image'), 'asset')
  assert.equal(layerOf('readme'), 'mixed')
})

test('multiple licences in one file are all recorded and marked multiple', () => {
  const text = MIT + '\n\n---\n\n' + APACHE
  assert.deepEqual(detectLicenses(text).sort(), ['Apache-2.0', 'MIT'])
  const record = buildRecord({ name: 'THIRD-PARTY.md', text, hash: { algorithm: 'sha256-content-v1', value: 'a'.repeat(64), bytes: text.length } })
  assert.equal(record.license, 'multiple')
  assert.equal(record.status, 'recorded')
  assert.equal(record.layer, 'asset')
})

test('a file with no recognisable licence stays unknown and raises a hold', () => {
  const record = buildRecord({ name: 'assets/whale.png', text: '', hash: null })
  assert.equal(record.license, 'unknown')
  assert.equal(record.status, 'hold')
  assert.ok(record.holds.includes('no licence identifier recognised'))
})

test('a noncommercial restriction is recorded and holds the item', () => {
  const record = buildRecord({ name: 'GALLERY.md', text: CC_BY_NC })
  assert.ok(record.licenses.includes('CC-BY-NC-4.0'))
  assert.equal(record.status, 'hold')
  assert.ok(record.holds.some((hold) => hold.includes('noncommercial')))
  assert.ok(record.restrictions.some((item) => item.id === 'noncommercial'))
})

test('a licence file shorter than a real licence is flagged, not trusted', () => {
  assert.equal(looksSubstantive('MIT'), false)
  const record = buildRecord({ name: 'LICENSE', text: 'MIT' })
  assert.equal(record.status, 'hold')
  assert.ok(record.holds.some((hold) => hold.includes('too short')))
  assert.equal(looksSubstantive(MIT), true)
})

test('sha256 is stable and distinguishes a one-byte change', async () => {
  const first = await hashBytes('abc')
  const second = await hashBytes('abd')
  assert.match(first.value, /^[0-9a-f]{64}$/)
  assert.equal(first.value, (await hashBytes('abc')).value)
  assert.notEqual(first.value, second.value)
  assert.equal(first.bytes, 3)
})

test('the manifest counts holds, layers and mixed licence states', () => {
  const records = [
    buildRecord({ name: 'LICENSE', text: MIT }),
    buildRecord({ name: 'GALLERY.md', text: CC_BY_NC }),
    buildRecord({ name: 'assets/a.png', text: '' }),
  ]
  const manifest = buildManifest({ records, generatedAt: '2026-12-03T02:30:00+08:00' })
  assert.equal(manifest.recordCount, 3)
  assert.equal(manifest.holdCount, 2)
  assert.deepEqual(manifest.layers, { 'code-or-package': 1, asset: 1, unknown: 1 })
  const summary = summarize(manifest)
  assert.deepEqual(summary, { files: 3, holds: 2, unknown: 1, multiple: 0, noncommercial: 1 })
})

test('validateManifest rejects a malformed hash and a missing licence field', () => {
  const good = buildManifest({ records: [buildRecord({ name: 'LICENSE', text: MIT, hash: { algorithm: 'sha256-content-v1', value: 'b'.repeat(64), bytes: 10 } })] })
  assert.deepEqual(validateManifest(good), { ok: true, problems: [] })
  assert.equal(validateManifest({ ...good, kind: 'x' }).ok, false)
  assert.equal(validateManifest({ ...good, schemaVersion: 9 }).ok, false)
  assert.equal(validateManifest({ ...good, records: [{ ...good.records[0], hash: { value: 'nope' } }] }).ok, false)
  const noLicense = { ...good, records: [{ ...good.records[0], license: undefined }] }
  assert.equal(validateManifest(noLicense).ok, false)
})

test('JSONL export is one object per line in file order', () => {
  const manifest = buildManifest({ records: [buildRecord({ name: 'b.md', text: MIT }), buildRecord({ name: 'a.md', text: MIT })] })
  const lines = toJsonl(manifest).split('\n')
  assert.equal(lines.length, 2)
  assert.equal(JSON.parse(lines[0]).file, 'a.md')
  assert.equal(JSON.parse(lines[1]).file, 'b.md')
})
