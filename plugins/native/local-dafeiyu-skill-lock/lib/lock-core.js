// Pure lockfile logic for the dsh-go native Skill lock plugin.
// No filesystem, no network, no subprocess: callers pass file contents in and
// get plain records back, so the panel and node:test share one seam.
import { createHash } from 'node:crypto'

export const LOCK_KIND = 'dafeiyu-skill-lock'
export const LOCK_SCHEMA = 1
export const LIMITS = Object.freeze({ maxSkills: 400, maxFilesPerSkill: 500, maxFileBytes: 512 * 1024, maxTotalText: 16 * 1024 * 1024 })

export class LockError extends Error {}

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Reject anything that could escape the Skill root instead of rewriting it. */
export function normalizePath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.includes('\0')) return null
  const value = path.replace(/\\/g, '/')
  if (value.startsWith('/') || value.startsWith('//') || /^[a-zA-Z]:/.test(value)) return null
  const parts = []
  for (const part of value.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') return null
    parts.push(part)
  }
  return parts.join('/')
}

/** Flat `key: scalar` frontmatter only. Nested blocks are skipped, never guessed. */
export function parseFrontmatter(source) {
  const text = String(source ?? '')
  const firstLine = text.startsWith('\ufeff') ? text.slice(1) : text
  if (!firstLine.startsWith('---')) return { present: false, fields: {}, reason: 'no frontmatter block' }
  const end = firstLine.indexOf('\n---', 3)
  if (end < 0) return { present: false, fields: {}, reason: 'unterminated frontmatter block' }
  const fields = {}
  for (const line of firstLine.slice(3, end).split('\n')) {
    const match = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line)
    if (!match) continue
    const raw = match[2].trim()
    if (raw === '' || raw === '|' || raw === '>') continue
    fields[match[1]] = raw.replace(/^["']|["']$/g, '')
  }
  const kept = Object.keys(fields).length
  return { present: true, fields, reason: kept === 0 ? 'frontmatter has no flat scalar fields' : undefined }
}

/**
 * sha256 over the sorted (path, size, content-digest) manifest.
 * The per-file digest is what makes a same-size edit visible: size alone cannot.
 * A file without a digest is hashed as its size only and lowers the coverage
 * count, so a caller can tell a full manifest from a partial one.
 */
export function hashFiles(files) {
  if (!Array.isArray(files)) throw new LockError('files must be an array')
  const rows = files
    .map((file) => ({
      path: normalizePath(file?.path),
      size: Number.isSafeInteger(file?.size) ? file.size : 0,
      digest: typeof file?.digest === 'string' && /^[0-9a-f]{64}$/.test(file.digest) ? file.digest : null,
    }))
    .filter((row) => row.path !== null)
    .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0))
  const manifest = rows.map((row) => row.path + '\u0000' + row.size + '\u0000' + (row.digest ?? '-')).join('\u0001')
  return {
    algorithm: 'sha256-manifest-v2',
    value: createHash('sha256').update(manifest, 'utf8').digest('hex'),
    fileCount: rows.length,
    digestedFiles: rows.filter((row) => row.digest !== null).length,
    bytes: rows.reduce((sum, row) => sum + row.size, 0),
  }
}

/** Per-file content digest the scanner records next to each path. */
export function digestContent(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(String(bytes ?? ''), 'utf8')
  return createHash('sha256').update(buffer).digest('hex')
}

/** sha256 of one picked file's bytes (the import path, where no directory exists). */
export function hashContent(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(String(bytes ?? ''), 'utf8')
  return { algorithm: 'sha256-content-v1', value: createHash('sha256').update(buffer).digest('hex'), fileCount: 1, bytes: buffer.length }
}

/** One Skill entry. Missing SKILL.md is recorded as incompatible, never dropped. */
export function buildEntry(input) {
  if (!isPlain(input)) throw new LockError('input must be a plain object')
  const files = (input.files ?? [])
    .map((file) => ({
      path: normalizePath(file?.path),
      size: Number.isSafeInteger(file?.size) ? file.size : 0,
      digest: typeof file?.digest === 'string' && /^[0-9a-f]{64}$/.test(file.digest) ? file.digest : null,
    }))
    .filter((file) => file.path !== null)
  const manifestText = typeof input.manifestText === 'string' ? input.manifestText : null
  const manifest = manifestText === null ? { present: false, fields: {}, reason: 'SKILL.md not read' } : parseFrontmatter(manifestText)
  const name = typeof manifest.fields.name === 'string' && manifest.fields.name.trim() !== '' ? manifest.fields.name.trim() : null
  const description = typeof manifest.fields.description === 'string' && manifest.fields.description.trim() !== '' ? manifest.fields.description.trim() : null
  const licenseFile = files.find((file) => /^(licen[cs]e|copying)(\.[a-z]+)?$/i.test(file.path))
  const missing = []
  if (name === null) missing.push('name')
  if (description === null) missing.push('description')
  const source = isPlain(input.source) ? { kind: String(input.source.kind ?? 'unknown'), location: String(input.source.location ?? '') } : { kind: 'unknown', location: String(input.root ?? '') }
  return {
    name,
    root: String(input.root ?? ''),
    source,
    version: manifest.fields.version ?? null,
    license: manifest.fields.license ?? null,
    licenseFile: licenseFile ? licenseFile.path : null,
    compatibility: { manifest: manifest.present ? 'frontmatter' : 'missing', fields: Object.keys(manifest.fields).sort(), missing, reason: manifest.reason ?? null },
    hash: input.hash ?? hashFiles(files),
    fileCount: files.length,
    files: files.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0)),
    contentDigest: files.find((file) => file.path === 'SKILL.md')?.digest ?? null,
  }
}

/**
 * Give every entry a stable id and record same-name collisions.
 * Ids stay stable across scans so drift is attributable to one Skill.
 */
export function assignIds(entries) {
  const list = (entries ?? []).map((entry) => ({ ...entry }))
  const seen = new Map()
  for (const entry of list) {
    const key = entry.name ?? '(unnamed)'
    seen.set(key, (seen.get(key) ?? 0) + 1)
  }
  const conflicts = []
  const used = new Set()
  for (const entry of list) {
    const key = entry.name ?? '(unnamed)'
    const duplicate = seen.get(key) > 1
    let id = entry.name ?? entry.root
    if (duplicate) {
      const suffix = String(entry.root ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || 'unknown'
      id = key + '@' + suffix
    }
    while (used.has(id)) id = id + '~'
    used.add(id)
    entry.id = id
    entry.conflict = duplicate ? { name: key, count: seen.get(key) } : null
  }
  for (const [name, count] of seen) if (count > 1) conflicts.push({ name, count })
  return { entries: list, conflicts: conflicts.sort((left, right) => left.name.localeCompare(right.name)) }
}

export function buildLockfile({ entries = [], roots = [], generatedAt = null } = {}) {
  const sorted = [...entries].sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
  return {
    kind: LOCK_KIND,
    schemaVersion: LOCK_SCHEMA,
    generatedAt,
    roots: roots.map(String),
    entryCount: sorted.length,
    entries: sorted,
  }
}

export function validateLockfile(lockfile) {
  const problems = []
  if (!isPlain(lockfile)) return { ok: false, problems: ['lockfile is not an object'] }
  if (lockfile.kind !== LOCK_KIND) problems.push('kind must be ' + LOCK_KIND)
  if (lockfile.schemaVersion !== LOCK_SCHEMA) problems.push('unsupported schemaVersion: ' + String(lockfile.schemaVersion))
  if (!Array.isArray(lockfile.entries)) return { ok: false, problems: [...problems, 'entries must be an array'] }
  const ids = new Set()
  lockfile.entries.forEach((entry, index) => {
    const at = 'entries[' + index + ']'
    if (!isPlain(entry)) return problems.push(at + ' is not an object')
    if (typeof entry.id !== 'string' || entry.id === '') problems.push(at + '.id must be a non-empty string')
    else if (ids.has(entry.id)) problems.push(at + '.id duplicates ' + entry.id)
    else ids.add(entry.id)
    if (!isPlain(entry.hash) || !/^[0-9a-f]{64}$/.test(String(entry.hash.value))) problems.push(at + '.hash.value must be 64 lowercase hex characters')
    if (!isPlain(entry.compatibility)) problems.push(at + '.compatibility is missing')
    if (!isPlain(entry.source)) problems.push(at + '.source is missing')
  })
  return { ok: problems.length === 0, problems }
}

/** Compare two lockfiles. Every change names both sides. */
export function diffLockfiles(previous, next) {
  const before = new Map(((previous?.entries ?? [])).map((entry) => [entry.id, entry]))
  const after = new Map(((next?.entries ?? [])).map((entry) => [entry.id, entry]))
  const added = [...after.keys()].filter((id) => !before.has(id))
  const removed = [...before.keys()].filter((id) => !after.has(id))
  const changed = []
  for (const [id, entry] of after) {
    const old = before.get(id)
    if (!old) continue
    const fields = []
    if (old.hash?.value !== entry.hash?.value) fields.push({ field: 'hash', from: old.hash?.value ?? null, to: entry.hash?.value ?? null })
    if (old.version !== entry.version) fields.push({ field: 'version', from: old.version, to: entry.version })
    if (old.license !== entry.license) fields.push({ field: 'license', from: old.license, to: entry.license })
    if (old.source?.location !== entry.source?.location) fields.push({ field: 'source', from: old.source?.location ?? null, to: entry.source?.location ?? null })
    if (fields.length > 0) changed.push({ id, fields })
  }
  const changedIds = new Set(changed.map((item) => item.id))
  return {
    added: added.sort(),
    removed: removed.sort(),
    changed,
    unchanged: [...after.keys()].filter((id) => before.has(id) && !changedIds.has(id)).sort(),
    summary: { added: added.length, removed: removed.length, changed: changed.length },
  }
}

/** Compact export: what a reader needs to re-verify, without the file list. */
export function exportLock(lockfile) {
  return {
    kind: LOCK_KIND,
    schemaVersion: LOCK_SCHEMA,
    generatedAt: lockfile?.generatedAt ?? null,
    entryCount: lockfile?.entries?.length ?? 0,
    entries: (lockfile?.entries ?? []).map((entry) => ({
      id: entry.id,
      source: entry.source,
      version: entry.version ?? null,
      license: entry.license ?? null,
      hash: entry.hash?.value ?? null,
      hashAlgorithm: entry.hash?.algorithm ?? null,
      compatibility: entry.compatibility?.manifest ?? 'missing',
    })),
  }
}

/** One sha256sum-style line per Skill, for a clipboard export that stays short. */
export function checksumLines(lockfile) {
  return (lockfile?.entries ?? []).map((entry) => (entry.hash?.value ?? '') + '  ' + entry.id + '  ' + (entry.source?.location ?? '')).join('\n')
}
