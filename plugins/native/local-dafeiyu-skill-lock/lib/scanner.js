// Read-only filesystem scanning of Skill directories.
// Reads directory entries, file sizes and SKILL.md text; never writes to a Skill
// root, never executes anything, never opens a network socket.
import { createHash } from 'node:crypto'
import { readdir, readFile, stat } from 'node:fs/promises'
import { delimiter as pathDelimiter, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { LIMITS, buildEntry, digestContent, normalizePath } from './lock-core.js'

const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', 'dist', 'build', '__pycache__'])
const MANIFEST = 'SKILL.md'

/** Thrown when the caller aborts a scan. Not a scan failure: nothing is written. */
export class ScanAborted extends Error {
  constructor(message = 'scan aborted') {
    super(message)
    this.name = 'ScanAborted'
    this.aborted = true
  }
}

/** Stop at a directory or file boundary when the caller asked to stop. */
function checkAbort(signal) {
  if (signal?.aborted === true) throw new ScanAborted()
}

/**
 * The Skill roots looked at when the caller names none.
 * `DSH_SKILL_LOCK_ROOTS` (path-delimiter separated) wins, so a host can point the
 * plugin at one directory without this plugin inventing a settings store.
 */
export function defaultRoots(env = process.env, home = homedir()) {
  const explicit = typeof env.DSH_SKILL_LOCK_ROOTS === 'string' ? env.DSH_SKILL_LOCK_ROOTS.trim() : ''
  if (explicit !== '') {
    return explicit.split(pathDelimiter).map((part) => part.trim()).filter((part) => part !== '')
  }
  const dshHome = env.DSH_HOME && env.DSH_HOME.trim() !== '' ? env.DSH_HOME : join(home, '.dsh')
  return [join(dshHome, 'skills')]
}

/** Directories that are not Skill containers and must not be walked into. */
export function isSkippedDirectory(name) {
  return SKIP_DIRS.has(name)
}

async function listFiles(root, budget, signal) {
  const files = []
  const queue = [{ directory: root, prefix: '' }]
  while (queue.length > 0) {
    checkAbort(signal)
    const { directory, prefix } = queue.shift()
    let entries
    try {
      entries = await readdir(directory, { withFileTypes: true })
    } catch {
      return { files, error: 'unreadable directory', truncated: false }
    }
    for (const entry of entries) {
      checkAbort(signal)
      if (files.length >= LIMITS.maxFilesPerSkill) return { files, error: null, truncated: true }
      if (entry.isSymbolicLink()) continue
      const relative = normalizePath(prefix === '' ? entry.name : prefix + '/' + entry.name)
      if (relative === null) continue
      if (entry.isDirectory()) {
        if (isSkippedDirectory(entry.name)) continue
        queue.push({ directory: join(directory, entry.name), prefix: relative })
        continue
      }
      if (!entry.isFile()) continue
      try {
        const info = await stat(join(directory, entry.name))
        // A file too large to read is still recorded by size, so the lock keeps
        // its shape; it carries no digest and lowers hash.digestedFiles.
        if (info.size > LIMITS.maxFileBytes) {
          files.push({ path: relative, size: info.size, digest: null })
          continue
        }
        budget.bytes += info.size
        if (budget.bytes > LIMITS.maxTotalText) return { files, error: 'skill exceeds the total read budget', truncated: true }
        const bytes = await readFile(join(directory, entry.name))
        files.push({ path: relative, size: info.size, digest: digestContent(bytes) })
      } catch {
        continue
      }
    }
  }
  return { files, error: null, truncated: false }
}

/**
 * Scan one directory as a Skill. Returns null when it cannot be read at all.
 * @param {{ root: string, budget: { bytes: number } }} input
 */
export async function scanSkill({ root, budget, signal }) {
  checkAbort(signal)
  const absolute = resolve(root)
  try {
    if (!(await stat(absolute)).isDirectory()) return null
  } catch {
    return null
  }
  const listed = await listFiles(absolute, budget, signal)
  let manifestText = null
  if (listed.files.some((file) => file.path === MANIFEST)) {
    try {
      manifestText = await readFile(join(absolute, MANIFEST), 'utf8')
    } catch {
      manifestText = null
    }
  }
  const entry = buildEntry({ root: absolute, files: listed.files, manifestText, source: { kind: 'local-directory', location: absolute } })
  if (listed.error !== null) entry.compatibility.reason = listed.error
  else if (listed.truncated) entry.compatibility.reason = 'file list truncated at the reader limit'
  return entry
}

/**
 * Scan every Skill directory under the given roots. A root that is itself a
 * Skill directory is scanned as one Skill.
 * @param {{ roots: string[] }} input
 */
export async function scanRoots({ roots, signal }) {
  const entries = []
  const skipped = []
  const scannedRoots = []
  const budget = { bytes: 0 }
  for (const root of roots ?? []) {
    checkAbort(signal)
    if (entries.length >= LIMITS.maxSkills) break
    const absolute = resolve(root)
    scannedRoots.push(absolute)
    let children
    try {
      children = await readdir(absolute, { withFileTypes: true })
    } catch {
      entries.push({
        name: null,
        root: absolute,
        source: { kind: 'local-directory', location: absolute },
        version: null,
        license: null,
        licenseFile: null,
        compatibility: { manifest: 'missing', fields: [], missing: ['name', 'description'], reason: 'root is not readable' },
        hash: { algorithm: 'sha256-manifest-v1', value: null, fileCount: 0, bytes: 0 },
        fileCount: 0,
        files: [],
        unreadable: true,
      })
      continue
    }
    if (children.some((child) => child.isFile() && child.name === MANIFEST)) {
      const entry = await scanSkill({ root: absolute, budget, signal })
      if (entry !== null) entries.push(entry)
      continue
    }
    const directories = children
      .filter((child) => child.isDirectory() && !isSkippedDirectory(child.name))
      .map((child) => child.name)
      .sort()
    for (const name of directories) {
      checkAbort(signal)
      if (entries.length >= LIMITS.maxSkills) break
      const child = join(absolute, name)
      // Only a directory that holds SKILL.md is a Skill. Anything else is
      // reported as skipped rather than entered as a nameless lock entry.
      let hasManifest = false
      try {
        hasManifest = (await readdir(child)).includes(MANIFEST)
      } catch {
        hasManifest = false
      }
      if (!hasManifest) {
        skipped.push({ root: child, reason: 'no ' + MANIFEST })
        continue
      }
      const entry = await scanSkill({ root: child, budget, signal })
      if (entry !== null) entries.push(entry)
    }
  }
  return { entries, roots: scannedRoots, skipped }
}

/** sha256 of one picked file's bytes. The importer has no directory to manifest. */
export function hashPicked(text) {
  const buffer = Buffer.from(typeof text === 'string' ? text : '', 'utf8')
  return { algorithm: 'sha256-content-v1', value: createHash('sha256').update(buffer).digest('hex'), fileCount: 1, bytes: buffer.length }
}

/**
 * Import one SKILL.md the app handed over. A picked file carries no directory,
 * so the entry says so instead of inventing a root.
 */
export function importManifest({ name, text, location = null }) {
  const content = typeof text === 'string' ? text : ''
  const label = String(name ?? '(picked file)')
  const entry = buildEntry({
    root: label,
    files: [{ path: MANIFEST, size: Buffer.byteLength(content, 'utf8'), digest: digestContent(content) }],
    manifestText: content,
    source: { kind: 'file-picker', location: String(location ?? label) },
  })
  entry.hash = { ...hashPicked(content), digestedFiles: 1 }
  entry.fileCount = 1
  return entry
}
