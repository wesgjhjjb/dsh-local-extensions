// Pure rights-manifest logic. No filesystem, no network, no subprocess.
// It reads licence text a caller already obtained and turns it into records.
// It never decides whether a use is legal; it only records what the text says.

export const RIGHTS_KIND = 'dafeiyu-asset-rights'
export const RIGHTS_SCHEMA = 1
export const LIMITS = Object.freeze({ maxFiles: 4, maxFileBytes: 256 * 1024, maxTotalBytes: 512 * 1024 })

export class RightsError extends Error {}

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** What kind of evidence a file is, from its name alone. */
export function classifyFile(name) {
  const base = String(name ?? '').split('/').pop() ?? ''
  const lower = base.toLowerCase()
  if (/^(licen[cs]e|copying)([-_.]|$)/.test(lower)) return 'license'
  if (/^notice(\.|$)/.test(lower)) return 'notice'
  if (/^readme(\.|$)/.test(lower)) return 'readme'
  if (/^(credits|attribution|third[-_]party)(\.|$)/.test(lower)) return 'credits'
  if (/\.(json|ya?ml|toml)$/.test(lower)) return 'manifest'
  if (/\.(png|jpe?g|webp|gif|svg|avif)$/.test(lower)) return 'image'
  return 'other'
}

/** Which layer a record belongs to: executable code or the artwork itself. */
export function layerOf(kind, name) {
  if (kind === 'license' || kind === 'manifest') return 'code-or-package'
  if (kind === 'image') return 'asset'
  if (kind === 'credits' || kind === 'notice') return 'asset'
  if (kind === 'readme') return 'mixed'
  return 'unknown'
}

const LICENSE_TOKENS = [
  ['MIT', /\bMIT\b(?!\s+licen[cs]ed?\s+under\s+the\s+MIT)/],
  ['Apache-2.0', /Apache License,?\s*(?:Version\s*)?2\.0|\bApache-2\.0\b/],
  ['GPL-3.0', /GNU General Public License[^\n]{0,40}(?:version|v)\s*3|\bGPL-?3/i],
  ['GPL-2.0', /GNU General Public License[^\n]{0,40}(?:version|v)\s*2|\bGPL-?2/i],
  ['LGPL-3.0', /GNU Lesser General Public License[^\n]{0,40}(?:version|v)\s*3|\bLGPL-?3/i],
  ['AGPL-3.0', /GNU Affero General Public License|\bAGPL-?3/i],
  ['MPL-2.0', /Mozilla Public License,?\s*(?:v\.?\s*)?2\.0|\bMPL-?2\.0\b/i],
  ['BSD-3-Clause', /BSD 3-Clause|Redistribution and use in source and binary forms/i],
  ['CC-BY-4.0', /Creative Commons Attribution 4\.0|\bCC[- ]BY[- ]4\.0\b/i],
  ['CC-BY-SA-4.0', /Creative Commons Attribution-ShareAlike 4\.0|\bCC[- ]BY[- ]SA[- ]4\.0\b/i],
  ['CC-BY-NC-4.0', /Creative Commons Attribution-NonCommercial|\bCC[- ]BY[- ]NC\b/i],
  ['CC0-1.0', /CC0 1\.0|Creative Commons Zero/i],
  ['Unlicense', /\bThe Unlicense\b|\bUnlicense\b/],
  ['SEE LICENSE IN FILE', /SEE LICEN[CS]E IN/i],
]

const RESTRICTIONS = [
  ['noncommercial', 'noncommercial use restriction', /non-?commercial|非商业|不得用于商业|禁止商用/i],
  ['no-derivatives', 'no-derivatives restriction', /no-?derivatives?|禁止演绎|不得修改/i],
  ['share-alike', 'share-alike obligation', /share-?alike|相同方式共享/i],
  ['attribution', 'attribution obligation', /attribution|署名|必须注明/i],
  ['no-redistribution', 'no-redistribution restriction', /do not redistribute|禁止转(?:发|售|载)|不得再分发/i],
  ['character-design-reserved', 'character/design rights reserved', /character design|角色设计|形象权|character rights/i],
  ['commercial-use-granted', 'commercial use granted', /commercial use (?:is )?(?:permitted|allowed|granted)|可用于商业/i],
]

/** Licence identifiers mentioned in a text, in document order, deduplicated. */
export function detectLicenses(text) {
  const source = String(text ?? '')
  const found = []
  for (const [id, pattern] of LICENSE_TOKENS) {
    if (pattern.test(source) && !found.includes(id)) found.push(id)
  }
  return found
}

/** Obligations and restrictions the text states, as ids. */
export function detectRestrictions(text) {
  const source = String(text ?? '')
  return RESTRICTIONS.filter(([, , pattern]) => pattern.test(source)).map(([id, label]) => ({ id, label }))
}

/** Is this file's text long enough to be a real licence rather than a placeholder? */
export function looksSubstantive(text) {
  const source = String(text ?? '').trim()
  return source.length >= 40
}

/** sha256 of the exact bytes the caller read. */
export async function hashBytes(bytes) {
  const buffer = typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : bytes
  if (!(buffer instanceof Uint8Array)) throw new RightsError('bytes must be a string or Uint8Array')
  const { createHash } = await import('node:crypto')
  return {
    algorithm: 'sha256-content-v1',
    value: createHash('sha256').update(buffer).digest('hex'),
    bytes: buffer.byteLength,
  }
}

/**
 * One record from one picked file. Everything unknown stays null and raises a hold.
 * @param {{ name: string, text: string, hash: object }} input
 */
export function buildRecord(input) {
  if (!isPlain(input)) throw new RightsError('input must be a plain object')
  const name = String(input.name ?? '(unnamed)')
  const kind = classifyFile(name)
  const text = typeof input.text === 'string' ? input.text : ''
  const licenses = detectLicenses(text)
  const restrictions = detectRestrictions(text)
  const substantive = looksSubstantive(text)
  const holds = []
  if (kind === 'license' && !substantive) holds.push('license file too short to read as a licence')
  if (licenses.length === 0) holds.push('no licence identifier recognised')
  if (restrictions.some((item) => item.id === 'noncommercial')) holds.push('noncommercial restriction stated')
  if (restrictions.some((item) => item.id === 'no-redistribution')) holds.push('redistribution restricted')
  return {
    file: name,
    kind,
    layer: layerOf(kind, name),
    source: { kind: 'user-picked-file', location: name },
    licenses,
    license: licenses.length === 0 ? 'unknown' : licenses.length === 1 ? licenses[0] : 'multiple',
    restrictions,
    status: holds.length === 0 ? 'recorded' : 'hold',
    holds,
    substantive,
    hash: input.hash ?? null,
    textBytes: Buffer.byteLength(text, 'utf8'),
  }
}

/** Whole manifest from the records the app produced. */
export function buildManifest({ records = [], generatedAt = null } = {}) {
  const list = [...records].sort((left, right) => (left.file < right.file ? -1 : left.file > right.file ? 1 : 0))
  const holds = list.filter((record) => record.status === 'hold')
  const layers = {}
  for (const record of list) layers[record.layer] = (layers[record.layer] ?? 0) + 1
  return {
    kind: RIGHTS_KIND,
    schemaVersion: RIGHTS_SCHEMA,
    generatedAt,
    recordCount: list.length,
    holdCount: holds.length,
    layers,
    records: list,
  }
}

export function validateManifest(manifest) {
  const problems = []
  if (!isPlain(manifest)) return { ok: false, problems: ['manifest is not an object'] }
  if (manifest.kind !== RIGHTS_KIND) problems.push('kind must be ' + RIGHTS_KIND)
  if (manifest.schemaVersion !== RIGHTS_SCHEMA) problems.push('unsupported schemaVersion: ' + String(manifest.schemaVersion))
  if (!Array.isArray(manifest.records)) return { ok: false, problems: [...problems, 'records must be an array'] }
  manifest.records.forEach((record, index) => {
    const at = 'records[' + index + ']'
    if (!isPlain(record)) return problems.push(at + ' is not an object')
    if (typeof record.file !== 'string' || record.file === '') problems.push(at + '.file must be a non-empty string')
    if (!isPlain(record.hash) || !/^[0-9a-f]{64}$/.test(String(record.hash.value))) problems.push(at + '.hash.value must be 64 lowercase hex characters')
    if (!['recorded', 'hold'].includes(record.status)) problems.push(at + '.status must be recorded or hold')
    if (record.license === undefined) problems.push(at + '.license is missing; unknown must be explicit')
  })
  return { ok: problems.length === 0, problems }
}

/** JSONL: one record per line, deterministic order. */
export function toJsonl(manifest) {
  return (manifest?.records ?? []).map((record) => JSON.stringify(record)).join('\n')
}

/** Short human summary for a toast or the panel header. */
export function summarize(manifest) {
  const records = manifest?.records ?? []
  const unknown = records.filter((record) => record.license === 'unknown').length
  const multiple = records.filter((record) => record.license === 'multiple').length
  const noncommercial = records.filter((record) => record.restrictions.some((item) => item.id === 'noncommercial')).length
  return { files: records.length, holds: manifest?.holdCount ?? 0, unknown, multiple, noncommercial }
}
