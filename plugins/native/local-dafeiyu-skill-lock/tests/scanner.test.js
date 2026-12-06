import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { scanRoots, scanSkill, importManifest, defaultRoots, isSkippedDirectory, ScanAborted } from '../lib/scanner.js'

const manifest = (name, extra = '') => ['---', 'name: ' + name, 'description: Skill ' + name, extra, '---', '', '# ' + name, ''].filter((line) => line !== '').join('\n')

async function fixture(layout) {
  const root = await mkdtemp(join(tmpdir(), 'skill-lock-'))
  for (const [relative, content] of Object.entries(layout)) {
    const absolute = join(root, relative)
    await mkdir(join(absolute, '..'), { recursive: true })
    await writeFile(absolute, content, 'utf8')
  }
  return root
}

test('a root full of Skill directories yields one entry each, sorted', async () => {
  const root = await fixture({
    'beta/SKILL.md': manifest('beta-skill', 'version: 2.0.0'),
    'alpha/SKILL.md': manifest('alpha-skill'),
    'alpha/references/notes.md': '# notes',
    'not-a-skill/readme.txt': 'hello',
  })
  try {
    const { entries, roots, skipped } = await scanRoots({ roots: [root] })
    assert.deepEqual(roots, [root])
    assert.deepEqual(skipped.map((item) => item.reason), ['no SKILL.md'], 'a directory without SKILL.md is reported as skipped, not as a nameless Skill')
    assert.deepEqual(entries.map((entry) => entry.name).sort(), ['alpha-skill', 'beta-skill'])
    const alpha = entries.find((entry) => entry.name === 'alpha-skill')
    assert.deepEqual(alpha.files.map((file) => file.path).sort(), ['SKILL.md', 'references/notes.md'])
    assert.equal(alpha.source.kind, 'local-directory')
    assert.equal(alpha.compatibility.manifest, 'frontmatter')
    assert.match(alpha.hash.value, /^[0-9a-f]{64}$/)
    assert.equal(entries.find((entry) => entry.name === 'beta-skill').version, '2.0.0')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a root that is itself a Skill is scanned as one Skill', async () => {
  const root = await fixture({ 'SKILL.md': manifest('solo-skill') })
  try {
    const { entries } = await scanRoots({ roots: [root] })
    assert.equal(entries.length, 1)
    assert.equal(entries[0].name, 'solo-skill')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('an unreadable root is reported, not silently dropped', async () => {
  const missing = join(tmpdir(), 'skill-lock-does-not-exist-' + process.pid)
  const { entries } = await scanRoots({ roots: [missing] })
  assert.equal(entries.length, 1)
  assert.equal(entries[0].unreadable, true)
  assert.equal(entries[0].compatibility.manifest, 'missing')
})

test('node_modules and .git are not walked into', async () => {
  assert.equal(isSkippedDirectory('node_modules'), true)
  assert.equal(isSkippedDirectory('.git'), true)
  assert.equal(isSkippedDirectory('references'), false)
  const root = await fixture({
    'demo/SKILL.md': manifest('demo'),
    'demo/node_modules/pkg/index.js': 'module.exports = 1',
    'demo/.git/config': '[core]',
  })
  try {
    const entry = await scanSkill({ root: join(root, 'demo'), budget: { bytes: 0 } })
    assert.deepEqual(entry.files.map((file) => file.path), ['SKILL.md'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a picked SKILL.md imports on content hash alone and is marked file-picker', () => {
  const entry = importManifest({ name: 'downloaded/SKILL.md', text: manifest('picked-skill') })
  assert.equal(entry.name, 'picked-skill')
  assert.equal(entry.source.kind, 'file-picker')
  assert.equal(entry.hash.algorithm, 'sha256-content-v1')
  assert.equal(entry.fileCount, 1)
  assert.equal(importManifest({ name: 'x', text: 'no frontmatter' }).compatibility.manifest, 'missing')
})

test('same-size content change must alter the lock hash', async () => {
  const body = (version) => ['---', 'name: drift-skill', 'description: x', 'version: ' + version, '---', '', 'BODY', ''].join('\n')
  const before = body('1.0')
  const after = body('1.1')
  assert.equal(Buffer.byteLength(before, 'utf8'), Buffer.byteLength(after, 'utf8'), 'the fixture must keep the byte length equal')
  const root = await fixture({ 'demo/SKILL.md': before })
  try {
    const first = await scanSkill({ root: join(root, 'demo'), budget: { bytes: 0 } })
    await writeFile(join(root, 'demo', 'SKILL.md'), after, 'utf8')
    const second = await scanSkill({ root: join(root, 'demo'), budget: { bytes: 0 } })
    assert.notEqual(second.hash.value, first.hash.value, 'a same-size content edit must change the lock hash')
    assert.equal(second.hash.bytes, first.hash.bytes, 'sizes stay equal, so only content digests can explain the change')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('defaultRoots honours DSH_HOME', () => {
  assert.deepEqual(defaultRoots({ DSH_HOME: '/custom/dsh' }, '/home/u'), ['/custom/dsh/skills'])
  assert.deepEqual(defaultRoots({}, '/home/u'), ['/home/u/.dsh/skills'])
})

test('an already-aborted signal stops before touching the filesystem', async () => {
  const root = await fixture({ 'a/SKILL.md': manifest('a-skill') })
  try {
    const controller = new AbortController()
    controller.abort()
    await assert.rejects(() => scanRoots({ roots: [root], signal: controller.signal }), (error) => error instanceof ScanAborted && error.aborted === true)
    await assert.rejects(() => scanSkill({ root: join(root, 'a'), budget: { bytes: 0 }, signal: controller.signal }), ScanAborted)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('aborting mid-scan stops at a directory boundary instead of finishing the walk', async () => {
  const layout = {}
  for (let index = 0; index < 40; index += 1) layout['s' + index + '/SKILL.md'] = manifest('skill-' + index)
  for (let index = 0; index < 40; index += 1) for (let f = 0; f < 5; f += 1) layout['s' + index + '/refs/' + f + '.md'] = '# ref'
  const root = await fixture(layout)
  try {
    const controller = new AbortController()
    const running = scanRoots({ roots: [root], signal: controller.signal })
    controller.abort()
    const outcome = await running.then((value) => ({ ok: true, value }), (error) => ({ ok: false, error }))
    assert.equal(outcome.ok, false, 'an abort rejects rather than returning a partial list')
    assert.equal(outcome.error instanceof ScanAborted, true)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
