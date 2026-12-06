// Writes for the migration planner. Only two things ever leave memory here:
// a plan report and the reversible JSONL, both under the plugin's own
// plugin-data directory. Source files are opened read-only by the caller and
// are never a write target of this module.
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { MAPPING_VERSION } from './inventory-core.js'

export const OUTPUT_FORMAT = 'dafeiyu-memory-plan/1'
export const JSONL_LINE_LIMIT = 64 * 1024

/** pluginDataDirectory(env, home) is the only write root. */
export function pluginDataDirectory(env, home, name = 'local-dafeiyu-memory-interchange') {
  const dshHome = env?.DSH_HOME && String(env.DSH_HOME).trim() !== '' ? String(env.DSH_HOME) : join(home, '.dsh')
  return join(dshHome, 'dsh-go', 'plugin-data', name)
}

export function stamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0')
  return date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) + '-' + pad(date.getHours()) + pad(date.getMinutes()) + pad(date.getSeconds())
}

/** A run directory that cannot collide with an earlier run. */
/** Candidate run directories, newest first: sequential suffixes, no randomness. */
export function runDirectoryCandidates(root, date = new Date()) {
  const base = join(root, 'runs', stamp(date))
  return Array.from({ length: 100 }, (_, index) => (index === 0 ? base : base + '-' + index))
}

function jsonlRow(row) {
  return JSON.stringify({
    id: row.id,
    id_kind: row.id_kind,
    stable_id: row.stable_id,
    content: row.content,
    source_plugin: row.source_plugin,
    source_file: row.source_file,
    source_record_id: row.source_record_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    timezone: row.timezone,
    tags: row.tags,
    kind: row.kind,
    confidence: row.confidence,
    unmapped_fields: row.unmapped_fields,
    content_sha256: row.content_sha256,
    raw_record_sha256: row.raw_record_sha256,
    mapping_version: MAPPING_VERSION,
    status: row.status,
    mapping: row.mapping,
  })
}

/**
 * Build everything a run writes, without touching the disk. Callers can diff
 * this in a dry run before committing it.
 */
export function buildRunArtifacts({ inventory, plan, mapping, mapped, now = new Date().toISOString() }) {
  const files = []
  const lines = []
  const rows = mapped?.rows ?? plan?.rows ?? []
  const manifest = {
    kind: OUTPUT_FORMAT,
    mapping_version: MAPPING_VERSION,
    generated_at: now,
    source_count: 0,
    record_count: 0,
    counts: plan?.counts ?? {},
    mapping,
    mapping_applied: true,
    mapping_effect: plan?.mapping_effect ?? null,
    sources: [],
    unmapped_fields: plan?.unmapped_fields ?? [],
    source_untouched: true,
  }
  for (const file of inventory ?? []) {
    manifest.source_count += 1
    manifest.sources.push({ name: file.name, location: file.location, bytes: file.bytes, format: file.format, file_sha256: file.file_sha256, records: file.records?.length ?? 0 })
  }
  for (const row of rows) {
    const line = jsonlRow(row)
    if (Buffer.byteLength(line, 'utf8') > JSONL_LINE_LIMIT) {
      manifest.sources.push({ name: row.source_file, skipped_record: row.source_record_id ?? row.stable_id, reason: '记录超过单行上限，未写入' })
      continue
    }
    lines.push(line)
    manifest.record_count += 1
  }
  files.push({ name: 'migrated.jsonl', text: lines.length > 0 ? lines.join('\n') + '\n' : '' })
  files.push({ name: 'migration-manifest.json', text: JSON.stringify(manifest, null, 2) + '\n' })
  const rollback = {
    kind: OUTPUT_FORMAT + '/rollback',
    generated_at: now,
    steps: [
      '确认没有别的 DSH 进程在写这个 run 目录',
      '删除本 run 目录即可回到写入前的状态（插件只在本目录写过文件）',
      '源文件未被修改：迁移前后对比 manifest.sources[].file_sha256 即可证明',
    ],
    source_files_modified: [],
  }
  files.push({ name: 'rollback-manifest.json', text: JSON.stringify(rollback, null, 2) + '\n' })
  return { files, manifest }
}

/** Commit a run: create the run directory, then write each file once. */
export async function writeRun({ root, artifacts, now = new Date() }) {
  await mkdir(join(root, 'runs'), { recursive: true })
  let dir = null
  for (const candidate of runDirectoryCandidates(root, now)) {
    try {
      // Exclusive: mkdir fails with EEXIST if another run already took this name.
      await mkdir(candidate)
      dir = candidate
      break
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
    }
  }
  if (dir === null) throw new Error('无法创建本次运行的独立目录：100 个候选名都被占用了')
  const written = []
  for (const file of artifacts.files) {
    const path = join(dir, file.name)
    await writeFile(path, file.text, { encoding: 'utf8', flag: 'wx' })
    written.push({ name: file.name, path, bytes: Buffer.byteLength(file.text, 'utf8') })
  }
  return { dir, written }
}

/** Re-read a run to prove what was written is what the plan said. */
export async function verifyRun({ dir, artifacts }) {
  const problems = []
  for (const file of artifacts.files) {
    try {
      const text = await readFile(join(dir, file.name), 'utf8')
      if (text !== file.text) problems.push(file.name + ' 内容与内存中的不一致')
    } catch (error) {
      problems.push(file.name + ' 读不回来：' + String(error?.message ?? error))
    }
  }
  return { ok: problems.length === 0, problems }
}

/** Never write over an earlier run: the flag is 'wx', so an existing name throws. */
export async function statOrNull(path) {
  try {
    return await stat(path)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}
