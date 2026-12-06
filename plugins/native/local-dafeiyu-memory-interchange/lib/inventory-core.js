// Pure inventory core for the dsh-go native memory migration planner.
//
// No filesystem, no network, no subprocess: callers pass file text in and get
// plain JSON records back, so the panel, the tests and any external check share
// one seam. Nothing here decides what a field *means*: it reads whitelisted
// field names only, keeps every record verbatim with its own hashes, and marks
// anything it cannot establish as unknown.
import { createHash } from 'node:crypto'

export const MAPPING_VERSION = 'dafeiyu-memory-plan/1'
export const LIMITS = Object.freeze({ maxFiles: 4, maxFileBytes: 2 * 1024 * 1024, maxRecords: 5000, previewBytes: 160, maxFieldsPerRecord: 64, maxFieldChars: 4000 })

/** Whitelists, not guesses: a field is only read when its name is on the list. */
export const ID_FIELDS = Object.freeze(['id', '_id', 'uuid'])
export const CONTENT_FIELDS = Object.freeze(['content', 'text', 'body', 'memory', 'value'])
export const TIME_FIELDS = Object.freeze(['created_at', 'createdAt', 'timestamp', 'time', 'date'])
export const UPDATE_FIELDS = Object.freeze(['updated_at', 'updatedAt', 'modified_at'])
export const TAG_FIELDS = Object.freeze(['tags', 'labels'])
export const KIND_FIELDS = Object.freeze(['kind', 'type', 'category'])
export const CONTAINER_FIELDS = Object.freeze(['records', 'data', 'items', 'memories', 'entries', 'notes'])
export const SURFACE_FIELDS = Object.freeze([...ID_FIELDS, ...CONTENT_FIELDS, ...TIME_FIELDS, ...UPDATE_FIELDS, ...TAG_FIELDS, ...KIND_FIELDS])

/** Targets the plan may write. Anything else is refused, not renamed. */
export const TARGET_FIELDS = Object.freeze(['id', 'content', 'created_at', 'updated_at', 'timezone', 'tags', 'kind', 'confidence'])

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex')

/** Stable JSON so the same record always hashes the same way. */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']'
  const keys = Object.keys(value).sort()
  return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}'
}

function firstPresent(record, fields) {
  return fields.find((field) => Object.hasOwn(record, field) && record[field] !== null && record[field] !== undefined) ?? null
}

function asText(value) {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value === null || value === undefined) return null
  return canonicalJson(value)
}

function asTags(value) {
  if (Array.isArray(value)) return value.map(asText).filter((tag) => tag !== null)
  if (typeof value === 'string') return value.split(',').map((tag) => tag.trim()).filter((tag) => tag !== '')
  return []
}

/** File type by content, because a name is a claim and not evidence. */
export function classifyFile({ text }) {
  const body = String(text ?? '').replace(/^\ufeff/, '')
  if (body.trim() === '') return 'empty'
  const trimmed = body.trimStart()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed)
      return 'json'
    } catch {
      const lines = trimmed.split('\n').map((line) => line.trim()).filter((line) => line !== '')
      const parsed = lines.filter((line) => {
        try {
          JSON.parse(line)
          return true
        } catch {
          return false
        }
      })
      if (lines.length > 1 && parsed.length > 0) return 'jsonl'
      return 'unknown'
    }
  }
  if (trimmed.startsWith('---') || /^#{1,6}\s+\S/m.test(body)) return 'markdown'
  return 'unknown'
}

/** Flat key: scalar frontmatter only; nested blocks are skipped, never guessed. */
export function parseFrontmatter(source) {
  const text = String(source ?? '').replace(/^\ufeff/, '')
  if (!text.startsWith('---')) return { present: false, fields: {}, reason: 'no frontmatter block' }
  const end = text.indexOf('\n---', 3)
  if (end < 0) return { present: false, fields: {}, reason: 'unterminated frontmatter block' }
  const fields = {}
  for (const line of text.slice(3, end).split('\n')) {
    const match = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line)
    if (!match) continue
    const raw = match[2].trim()
    if (raw === '' || raw === '|' || raw === '>') continue
    fields[match[1]] = raw.replace(/^["']|["']$/g, '')
  }
  return { present: true, fields }
}

/** Markdown splits on headings; the heading path is the position record. */
export function splitMarkdownSections(text) {
  const body = String(text ?? '').replace(/^\ufeff/, '')
  let rest = body
  let frontmatter = { present: false, fields: {} }
  if (body.startsWith('---')) {
    const end = body.indexOf('\n---', 3)
    if (end >= 0) {
      frontmatter = parseFrontmatter(body)
      const after = body.indexOf('\n', end + 4)
      rest = after < 0 ? '' : body.slice(after + 1)
    }
  }
  const lines = rest.split('\n')
  const sections = []
  let current = { heading: null, path: [], lines: [] }
  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.*\S)\s*$/.exec(line)
    if (heading) {
      if (current.lines.some((entry) => entry.trim() !== '') || current.heading !== null) sections.push(current)
      const level = heading[1].length
      const path = current.path.slice(0, level - 1)
      path[level - 1] = heading[2].trim()
      current = { heading: heading[2].trim(), path: path.filter(Boolean), lines: [] }
      continue
    }
    current.lines.push(line)
  }
  if (current.lines.some((entry) => entry.trim() !== '') || current.heading !== null) sections.push(current)
  return { frontmatter, sections }
}

function baseRecord({ source_file, source_plugin = null, raw }) {
  return {
    id: null,
    id_kind: 'unknown',
    id_field: null,
    stable_id: null,
    stable_id_basis: null,
    content: '',
    content_field: null,
    other_text_fields: [],
    /** Only whitelisted source fields, kept verbatim, so a mapping can read them. */
    raw_fields: {},
    source_plugin,
    source_file,
    source_record_id: null,
    created_at: null,
    updated_at: null,
    timezone: null,
    tags: [],
    kind: null,
    confidence: null,
    content_sha256: sha256(''),
    raw_record_sha256: sha256(raw),
    mapping_version: MAPPING_VERSION,
    status: 'mapped',
  }
}

function finalizeRecord(record, { hasId, idField }) {
  record.id = hasId ? record.source_record_id : null
  record.id_kind = hasId ? 'source' : 'unknown'
  record.id_field = idField
  record.content_sha256 = sha256(record.content)
  return record
}

function recordFromObject(object, meta) {
  const record = baseRecord({ source_file: meta.source_file, source_plugin: meta.source_plugin, raw: canonicalJson(object) })
  const idField = firstPresent(object, ID_FIELDS)
  const idValue = idField === null ? null : asText(object[idField])
  const contentField = firstPresent(object, CONTENT_FIELDS)
  const contentValue = contentField === null ? null : asText(object[contentField])
  const timeField = firstPresent(object, TIME_FIELDS)
  const updateField = firstPresent(object, UPDATE_FIELDS)
  const tagField = firstPresent(object, TAG_FIELDS)
  const kindField = firstPresent(object, KIND_FIELDS)

  record.source_record_id = idValue
  record.content = contentValue ?? ''
  record.content_field = contentField
  // Any other whitelisted text field is an ambiguity even when its value matches:
  // identical values still leave "which field is authoritative" unresolved, so it
  // is reported as a candidate instead of being silently collapsed into one.
  record.other_text_fields = CONTENT_FIELDS.filter((field) => field !== contentField && Object.hasOwn(object, field) && object[field] !== null && object[field] !== undefined)
  record.created_at = timeField === null ? null : asText(object[timeField])
  record.updated_at = updateField === null ? null : asText(object[updateField])
  record.tags = tagField === null ? [] : asTags(object[tagField])
  record.kind = kindField === null ? null : asText(object[kindField])
  record.confidence = typeof object.confidence === 'number' && Number.isFinite(object.confidence) ? object.confidence : null
  // Every flat scalar field is kept, not only the whitelisted ones: the user may
  // legitimately map note or memo to content. This is still a copy, never an
  // interpretation - the mapping only reads the exact field the user names.
  let kept = 0
  for (const field of Object.keys(object)) {
    if (kept >= LIMITS.maxFieldsPerRecord) break
    const value = object[field]
    if (value === null || value === undefined || typeof value === 'object') continue
    const text = asText(value)
    if (text === null || text.length > LIMITS.maxFieldChars) continue
    record.raw_fields[field] = text
    kept += 1
  }
  finalizeRecord(record, { hasId: idValue !== null, idField })
  if (contentValue === null) record.status = 'unmapped'
  else if (record.other_text_fields.length > 0) record.status = 'candidate'
  return record
}

function markdownRecords({ frontmatter, sections, source_file, source_plugin }) {
  const records = []
  for (const section of sections) {
    const content = section.lines.join('\n').trim()
    if (content === '' && section.heading === null) continue
    const headingPath = section.path.join(' / ')
    const rawText = (section.heading === null ? '' : '#'.repeat(section.path.length || 1) + ' ' + section.heading + '\n') + content
    const record = baseRecord({ source_file, source_plugin, raw: rawText })
    record.content = content
    record.content_field = 'body'
    record.raw_fields.body = content
    record.stable_id = sha256([source_file, headingPath, content].join('\u0000')).slice(0, 24)
    record.stable_id_basis = 'sha256(source_file + heading_path + content)'
    record.kind = section.heading === null ? null : (section.path[0] ?? null)
    // File-level frontmatter is not copied onto every section: that would invent
    // ids and timestamps the source never gave each section.
    if (sections.length === 1 && frontmatter.present) {
      const idField = firstPresent(frontmatter.fields, ID_FIELDS)
      const timeField = firstPresent(frontmatter.fields, TIME_FIELDS)
      const tagField = firstPresent(frontmatter.fields, TAG_FIELDS)
      if (idField !== null) { record.source_record_id = asText(frontmatter.fields[idField]); record.raw_fields[idField] = record.source_record_id }
      if (timeField !== null) { record.created_at = asText(frontmatter.fields[timeField]); record.raw_fields[timeField] = record.created_at }
      if (tagField !== null) { record.tags = asTags(frontmatter.fields[tagField]); record.raw_fields[tagField] = frontmatter.fields[tagField] }
    }
    finalizeRecord(record, { hasId: record.source_record_id !== null, idField: record.source_record_id === null ? null : 'frontmatter' })
    if (content === '') record.status = 'unmapped'
    records.push(record)
  }
  return records
}

export function parseExport({ name, text, location, source_plugin = null }) {
  const source_file = String(location ?? name ?? '(unnamed)')
  const format = classifyFile({ text })
  const errors = []
  let records = []
  let parsedFormat = format

  if (format === 'json' || format === 'jsonl') {
    if (format === 'json') {
      let value
      let parsed = true
      try {
        value = JSON.parse(String(text))
      } catch (error) {
        parsed = false
        errors.push({ source_file, line: null, reason: 'JSON 解析失败：' + String(error?.message ?? error).slice(0, 120) })
        parsedFormat = 'unknown'
      }
      if (parsed) {
        if (Array.isArray(value)) records = value.filter(isPlain).map((object) => recordFromObject(object, { source_file, source_plugin }))
        else if (isPlain(value)) {
          const container = CONTAINER_FIELDS.map((field) => value[field]).find(Array.isArray) ?? null
          if (container !== null) records = container.filter(isPlain).map((object) => recordFromObject(object, { source_file, source_plugin }))
          else {
            const entries = Object.entries(value).filter(([, entry]) => isPlain(entry))
            if (entries.length > 0) records = entries.map(([key, entry]) => recordFromObject({ id: entry.id ?? key, ...entry }, { source_file, source_plugin }))
            else records = [recordFromObject(value, { source_file, source_plugin })]
          }
        }
      }
    } else {
      const lines = String(text).split('\n')
      lines.forEach((line, index) => {
        const trimmed = line.trim()
        if (trimmed === '') return
        try {
          const value = JSON.parse(trimmed)
          if (isPlain(value)) records.push(recordFromObject(value, { source_file, source_plugin }))
          else errors.push({ source_file, line: index + 1, reason: '这一行不是 JSON 对象' })
        } catch (error) {
          errors.push({ source_file, line: index + 1, reason: 'JSON 解析失败：' + String(error?.message ?? error).slice(0, 120) })
        }
      })
    }
  } else if (format === 'markdown') {
    const { frontmatter, sections } = splitMarkdownSections(text)
    records = markdownRecords({ frontmatter, sections, source_file, source_plugin })
  } else if (format === 'empty') {
    errors.push({ source_file, line: null, reason: '文件是空的' })
    parsedFormat = 'empty'
  } else {
    errors.push({ source_file, line: null, reason: '认不出格式：既不是 JSON/JSONL，也不是 Markdown' })
  }

  if (records.length > LIMITS.maxRecords) {
    errors.push({ source_file, line: null, reason: '记录数超过上限 ' + LIMITS.maxRecords + '，只保留前 ' + LIMITS.maxRecords + ' 条' })
    records = records.slice(0, LIMITS.maxRecords)
  }

  // Same id, different content: keep both, mark both, never overwrite.
  const byId = new Map()
  for (const record of records) {
    if (record.source_record_id === null) continue
    const bucket = byId.get(record.source_record_id) ?? []
    bucket.push(record)
    byId.set(record.source_record_id, bucket)
  }
  const conflicts = []
  for (const [id, bucket] of byId) {
    if (bucket.length < 2) continue
    const hashes = new Set(bucket.map((record) => record.content_sha256))
    if (hashes.size < 2) continue
    for (const record of bucket) record.status = 'conflict'
    conflicts.push({ source_file, source_record_id: id, records: bucket.length, content_sha256: bucket.map((record) => record.content_sha256) })
  }

  // Same content, different id: report as duplicate candidates, merge nothing.
  const byContent = new Map()
  for (const record of records) {
    if (record.content === '') continue
    const bucket = byContent.get(record.content_sha256) ?? []
    bucket.push(record)
    byContent.set(record.content_sha256, bucket)
  }
  const duplicate_candidates = []
  for (const [hash, bucket] of byContent) {
    if (bucket.length < 2) continue
    const ids = new Set(bucket.map((record) => record.source_record_id ?? record.stable_id))
    if (ids.size < 2) continue
    duplicate_candidates.push({ source_file, content_sha256: hash, ids: [...ids] })
  }

  const unmapped_fields = [...new Set(records.flatMap((record) => record.other_text_fields))]
  const surface_fields = [...new Set(records.flatMap((record) => Object.keys(record.raw_fields)))]

  return { name, format: parsedFormat, records, errors, conflicts, duplicate_candidates, unmapped_fields, surface_fields }
}

/** One file in, one inventory row out. The digest is over the exact text read. */
export function inventoryFile({ name, text, location, source_plugin = null, bytes = null }) {
  const body = String(text ?? '')
  const parsed = parseExport({ name, text: body, location, source_plugin })
  return {
    name: String(name ?? '(unnamed)'),
    location: String(location ?? name ?? '(unnamed)'),
    bytes: bytes ?? Buffer.byteLength(body, 'utf8'),
    file_sha256: sha256(body),
    format: parsed.format,
    records: parsed.records,
    errors: parsed.errors,
    conflicts: parsed.conflicts,
    duplicate_candidates: parsed.duplicate_candidates,
    unmapped_fields: parsed.unmapped_fields,
    surface_fields: parsed.surface_fields,
  }
}

function valuesOf(record, sourceField) {
  // Exactly one lookup: the field the user named. No fallback to a similar
  // field and no reuse of the auto-detected content column.
  const fields = record.raw_fields ?? {}
  return Object.hasOwn(fields, sourceField) ? fields[sourceField] : undefined
}

function normalizeTarget(target, value) {
  if (value === undefined || value === null) return null
  if (target === 'tags') return asTags(value)
  if (target === 'confidence') return typeof value === 'number' && Number.isFinite(value) ? value : null
  return asText(value)
}

/**
 * Apply the user's explicit mapping. Deterministic and deliberately dumb:
 *   - only TARGET_FIELDS may be written; the rest is refused
 *   - a source field is read from the record's own whitelisted fields; nothing is
 *     inferred from a sibling field, the file name, or a "similar" name
 *   - unmapped targets keep the inventory value and are listed per row
 *   - one source field feeding several targets is reported as a collision
 */
const EMPTY_TARGET = Object.freeze({ content: '', tags: [], id: null, created_at: null, updated_at: null, timezone: null, kind: null, confidence: null })

function cellOf(row, target) {
  return Object.hasOwn(row, target) ? row[target] : null
}

function sameCell(left, right) {
  if (Array.isArray(left) || Array.isArray(right)) return canonicalJson(left ?? []) === canonicalJson(right ?? [])
  return left === right
}

/**
 * Apply the user's explicit mapping. Deterministic and deliberately dumb:
 *   - only TARGET_FIELDS may be written; the rest is refused, not renamed
 *   - an explicitly mapped target is authoritative: its value comes from the one
 *     field the user named, or becomes empty. It never falls back to the
 *     auto-detected column, because that would be an inference the user did not ask for
 *   - an unmapped target keeps whatever the inventory found, and is listed per row
 *   - one source field feeding several targets is reported as a collision
 */
export function applyMapping({ inventory, mapping = {} }) {
  const entries = Object.entries(mapping ?? {}).filter(([, source]) => typeof source === 'string' && source !== '')
  const refused = entries.filter(([target]) => !TARGET_FIELDS.includes(target)).map(([target, source]) => ({ target, source, reason: '目标字段不在白名单内，未写入' }))
  const usable = entries.filter(([target]) => TARGET_FIELDS.includes(target))
  const bySource = new Map()
  for (const [target, source] of entries) {
    const bucket = bySource.get(source) ?? new Set()
    bucket.add(target)
    bySource.set(source, bucket)
  }
  const collisions = []
  for (const [source, targets] of bySource) {
    if (targets.size > 1) collisions.push({ source_field: source, targets: [...targets] })
  }

  const rows = []
  const problems = []
  let changed = 0
  let unchanged = 0
  let applied = 0
  let missing = 0
  for (const file of inventory ?? []) {
    for (const record of file.records ?? []) {
      const row = {
        id: record.source_record_id,
        id_kind: record.id_kind,
        stable_id: record.stable_id,
        content: record.content,
        source_plugin: record.source_plugin,
        source_file: record.source_file,
        source_record_id: record.source_record_id,
        created_at: record.created_at,
        updated_at: record.updated_at,
        timezone: record.timezone,
        tags: record.tags,
        kind: record.kind,
        confidence: record.confidence,
        content_sha256: record.content_sha256,
        raw_record_sha256: record.raw_record_sha256,
        mapping_version: MAPPING_VERSION,
        status: record.status,
        mapping,
      }
      const unmapped = []
      for (const target of TARGET_FIELDS) {
        const source = mapping?.[target]
        if (typeof source !== 'string' || source === '') { unmapped.push(target); continue }
        const before = cellOf(row, target)
        const value = normalizeTarget(target, valuesOf(record, source))
        if (value === null) {
          // Explicitly mapped but absent in this record: empty, never inherited.
          row[target] = EMPTY_TARGET[target]
          unmapped.push(target)
          missing += 1
        } else {
          row[target] = value
          applied += 1
        }
        if (sameCell(before, row[target])) unchanged += 1
        else changed += 1
      }
      row.unmapped_fields = unmapped
      rows.push(row)
    }
  }
  for (const [target, source] of usable) {
    const present = (inventory ?? []).some((file) => (file.records ?? []).some((record) => valuesOf(record, source) !== undefined))
    if (!present) problems.push({ source_file: null, line: null, reason: '映射的源字段 "' + source + '" 在所有记录里都不存在（目标 ' + target + '）' })
  }
  return { rows, problems, collisions, refused, changed, unchanged, applied, missing }
}

function emptyCounts() {
  return { files: 0, records: 0, mapped: 0, candidate: 0, conflict: 0, invalid: 0, unmapped: 0, duplicates: 0, conflicts: 0 }
}

/** Dry run: counts, a bounded preview, and what the mapping would change. Writes nothing. */
export function planDryRun({ inventory, mapping = {}, now = new Date().toISOString(), limit = 200 }) {
  const counts = emptyCounts()
  const sources = []
  const problems = []
  const preview = []
  for (const file of inventory ?? []) {
    counts.files += 1
    if ((file.errors?.length ?? 0) > 0) counts.invalid += 1
    sources.push({ name: file.name, location: file.location, bytes: file.bytes, format: file.format, file_sha256: file.file_sha256, records: file.records?.length ?? 0, errors: file.errors?.length ?? 0 })
    for (const record of file.records ?? []) {
      counts.records += 1
      if (record.status === 'mapped') counts.mapped += 1
      else if (record.status === 'candidate') counts.candidate += 1
      else if (record.status === 'conflict') counts.conflict += 1
      else if (record.status === 'unmapped') counts.unmapped += 1
      if (preview.length < limit) {
        preview.push({
          source_file: record.source_file,
          source_record_id: record.source_record_id,
          id_kind: record.id_kind,
          stable_id: record.stable_id,
          content_preview: record.content.slice(0, LIMITS.previewBytes),
          content_sha256: record.content_sha256,
          raw_record_sha256: record.raw_record_sha256,
          created_at: record.created_at,
          status: record.status,
          other_text_fields: record.other_text_fields,
          unmapped_fields: TARGET_FIELDS.filter((target) => typeof mapping?.[target] !== 'string' || mapping[target] === ''),
        })
      }
    }
    for (const error of file.errors ?? []) problems.push({ source_file: error.source_file, line: error.line, reason: error.reason })
    counts.duplicates += file.duplicate_candidates?.length ?? 0
    counts.conflicts += file.conflicts?.length ?? 0
  }

  // The dry run already computes the mapped rows so the caller sees the exact
  // effect; nothing is written, and the source text is untouched.
  const mapped = applyMapping({ inventory, mapping })
  const mapping_effect = {
    targets: Object.keys(mapping ?? {}).sort(),
    changed: mapped.changed,
    unchanged: mapped.unchanged,
    applied: mapped.applied,
    missing: mapped.missing,
    collisions: mapped.collisions,
    refused: mapped.refused,
    rows_ready: mapped.rows.length,
  }
  for (const problem of mapped.problems) if (!problems.some((existing) => existing.reason === problem.reason)) problems.push(problem)

  const unmappedMapping = Object.keys(mapping ?? {}).filter((key) => mapping[key] === null || mapping[key] === undefined || mapping[key] === '')
  return {
    mapping_version: MAPPING_VERSION,
    generated_at: now,
    mapping,
    unmapped_mapping: unmappedMapping,
    unmapped_fields: [...new Set((inventory ?? []).flatMap((file) => file.unmapped_fields ?? []))],
    counts,
    mapping_effect,
    rows: mapped.rows,
    sources,
    problems,
    preview,
    preview_truncated: counts.records > preview.length,
    writes_source: false,
    writes_anywhere: false,
  }
}

export const __test = { canonicalJson, sha256, firstPresent, valuesOf }
