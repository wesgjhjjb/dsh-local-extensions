import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizePath, parseFrontmatter, hashFiles, hashContent, buildEntry, assignIds, buildLockfile, validateLockfile, diffLockfiles, exportLock, checksumLines } from '../lib/lock-core.js'

const goodManifest = ['---', 'name: demo-skill', 'description: A demo skill.', 'version: 1.2.3', 'license: MIT', '---', '', '# Demo', ''].join('\n')
const filesFor = (text = goodManifest) => [
  { path: 'SKILL.md', size: Buffer.byteLength(text, 'utf8') },
  { path: 'LICENSE', size: 3 },
]

test('paths that would escape the Skill root are rejected, not rewritten', () => {
  assert.equal(normalizePath('rules/one.md'), 'rules/one.md')
  assert.equal(normalizePath('./rules//one.md'), 'rules/one.md')
  assert.equal(normalizePath('a\\b.md'), 'a/b.md')
  assert.equal(normalizePath('../escape.md'), null)
  assert.equal(normalizePath('/etc/passwd'), null)
  assert.equal(normalizePath('C:\\Windows\\win.ini'), null)
  assert.equal(normalizePath(''), null)
  assert.equal(normalizePath('bad\u0000name'), null)
})

test('valid frontmatter is read; broken or nested frontmatter is reported, never guessed', () => {
  const good = parseFrontmatter(goodManifest)
  assert.equal(good.present, true)
  assert.equal(good.fields.name, 'demo-skill')
  assert.equal(good.fields.version, '1.2.3')
  assert.equal(parseFrontmatter('# no frontmatter').present, false)
  assert.equal(parseFrontmatter('---\nname: x\n').present, false)
  const nested = parseFrontmatter('---\nmetadata:\n  owner: someone\nname: y\n---\n')
  assert.equal(nested.fields.name, 'y')
  assert.equal(nested.fields.owner, undefined)
  const quoted = parseFrontmatter('---\nname: "q"\ndescription: \'single\'\n---\n')
  assert.equal(quoted.fields.name, 'q')
  assert.equal(quoted.fields.description, 'single')
})

test('a Skill without SKILL.md is kept and marked incompatible', () => {
  const entry = buildEntry({ root: '/skills/bare', files: [{ path: 'README.md', size: 12 }], source: { kind: 'local-directory', location: '/skills/bare' } })
  assert.equal(entry.name, null)
  assert.equal(entry.compatibility.manifest, 'missing')
  assert.deepEqual(entry.compatibility.missing, ['name', 'description'])
})

test('the manifest hash ignores file order but changes with content size', () => {
  const left = hashFiles([{ path: 'b.md', size: 2 }, { path: 'a.md', size: 1 }])
  const right = hashFiles([{ path: 'a.md', size: 1 }, { path: 'b.md', size: 2 }])
  assert.equal(left.value, right.value)
  assert.match(left.value, /^[0-9a-f]{64}$/)
  assert.notEqual(left.value, hashFiles([{ path: 'a.md', size: 1 }, { path: 'b.md', size: 3 }]).value)
})

test('a picked file hashes to the same value as the same bytes in a scan', () => {
  const text = '---\nname: imported\ndescription: x\n---\n'
  assert.equal(hashContent(Buffer.from(text, 'utf8')).value, hashContent(text).value)
  assert.notEqual(hashContent('a').value, hashContent('b').value)
})

test('an entry records source, version, license and compatibility', () => {
  const entry = buildEntry({ root: '/skills/demo', files: filesFor(), manifestText: goodManifest, source: { kind: 'local-directory', location: '/skills/demo' } })
  assert.equal(entry.name, 'demo-skill')
  assert.equal(entry.version, '1.2.3')
  assert.equal(entry.license, 'MIT')
  assert.equal(entry.source.kind, 'local-directory')
  assert.deepEqual(entry.compatibility.missing, [])
  assert.deepEqual(entry.files.map((file) => file.path), ['LICENSE', 'SKILL.md'])
})

test('an unknown source stays unknown instead of being invented', () => {
  const entry = buildEntry({ root: '/skills/demo', files: filesFor(), manifestText: goodManifest })
  assert.deepEqual(entry.source, { kind: 'unknown', location: '/skills/demo' })
})

test('same-name Skills get distinct ids and a recorded conflict', () => {
  const one = buildEntry({ root: '/skills/a/demo', files: filesFor(), manifestText: goodManifest, source: { kind: 'local-directory', location: '/skills/a/demo' } })
  const two = buildEntry({ root: '/skills/b/demo', files: filesFor(), manifestText: goodManifest, source: { kind: 'local-directory', location: '/skills/b/demo' } })
  const { entries, conflicts } = assignIds([one, two])
  assert.deepEqual(entries.map((entry) => entry.id), ['demo-skill@demo', 'demo-skill@demo~'])
  assert.deepEqual(conflicts, [{ name: 'demo-skill', count: 2 }])
  assert.equal(entries[0].conflict.count, 2)
})

test('validateLockfile rejects wrong kind, duplicate ids and a malformed hash', () => {
  const entry = buildEntry({ root: '/skills/demo', files: filesFor(), manifestText: goodManifest, source: { kind: 'local-directory', location: '/skills/demo' } })
  const good = buildLockfile({ entries: [{ ...entry, id: 'demo-skill' }], generatedAt: '2026-12-03T01:00:00+08:00', roots: ['/skills'] })
  assert.deepEqual(validateLockfile(good), { ok: true, problems: [] })
  assert.equal(validateLockfile({ ...good, kind: 'x' }).ok, false)
  assert.equal(validateLockfile({ ...good, schemaVersion: 2 }).ok, false)
  assert.equal(validateLockfile(undefined).ok, false)
  assert.equal(validateLockfile({ ...good, entries: [{ ...good.entries[0], hash: { value: 'nope' } }] }).ok, false)
  const duplicated = validateLockfile({ ...good, entries: [good.entries[0], good.entries[0]] })
  assert.equal(duplicated.ok, false)
  assert.ok(duplicated.problems.some((problem) => problem.includes('duplicates')))
})

test('hash drift between two scans is reported with both sides', () => {
  const before = buildLockfile({ entries: [{ ...buildEntry({ root: '/skills/demo', files: filesFor(), manifestText: goodManifest, source: { kind: 'local-directory', location: '/skills/demo' } }), id: 'demo-skill' }] })
  const changedText = goodManifest.replace('1.2.3', '1.2.4').replace('MIT', 'Apache-2.0') + '\r\n'
  const after = buildLockfile({ entries: [{ ...buildEntry({ root: '/skills/demo', files: filesFor(changedText), manifestText: changedText, source: { kind: 'local-directory', location: '/skills/demo' } }), id: 'demo-skill' }] })
  const diff = diffLockfiles(before, after)
  assert.deepEqual(diff.added, [])
  assert.deepEqual(diff.removed, [])
  assert.equal(diff.changed[0].id, 'demo-skill')
  assert.deepEqual(diff.changed[0].fields.map((field) => field.field).sort(), ['hash', 'license', 'version'])
  assert.equal(diff.summary.changed, 1)
  assert.deepEqual(diffLockfiles(null, after).added, ['demo-skill'])
  assert.deepEqual(diffLockfiles(after, null).removed, ['demo-skill'])
})

test('export and checksum stay stable and leak no file list', () => {
  const entry = { ...buildEntry({ root: '/skills/demo', files: filesFor(), manifestText: goodManifest, source: { kind: 'local-directory', location: '/skills/demo' } }), id: 'demo-skill' }
  const lock = buildLockfile({ entries: [entry], roots: ['/skills'], generatedAt: '2026-12-03T01:00:00+08:00' })
  const exported = exportLock(lock)
  assert.equal(exported.entryCount, 1)
  assert.equal(exported.entries[0].hash, entry.hash.value)
  assert.equal('files' in exported.entries[0], false)
  assert.equal(checksumLines(lock), entry.hash.value + '  demo-skill  /skills/demo')
})
