import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inventoryFile, planDryRun, applyMapping } from '../lib/inventory-core.js'
import { buildRunArtifacts, writeRun, verifyRun } from '../lib/plan-store.js'

const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex')
const dir = mkdtempSync(join(tmpdir(), 'demo-'))
const src = join(dir, 'mem.jsonl')
const original = [
  JSON.stringify({ id: 'm1', content: '第一条' }),
  JSON.stringify({ id: 'm2', body: '第二条', date: '2026-11-01' }),
  JSON.stringify({ id: 'm1', content: '冲突内容' }),
  '',
].join('\n')
writeFileSync(src, original)
const before = sha(readFileSync(src, 'utf8'))
const inv = [inventoryFile({ name: 'mem.jsonl', text: readFileSync(src, 'utf8'), location: src })]
const mapping = { content: 'content', id: 'id', created_at: 'date' }
const plan = planDryRun({ inventory: inv, mapping })
const mapped = applyMapping({ inventory: inv, mapping })
const artifacts = buildRunArtifacts({ inventory: inv, plan, mapping, mapped })
const out = await writeRun({ root: join(dir, 'data'), artifacts })
const after = sha(readFileSync(src, 'utf8'))
const check = await verifyRun({ dir: out.dir, artifacts })
console.log('source_sha_before =', before)
console.log('source_sha_after  =', after)
console.log('SOURCE_UNCHANGED  =', before === after)
console.log('counts            =', JSON.stringify(plan.counts))
console.log('mapping_effect    =', JSON.stringify({ changed: plan.mapping_effect.changed, unchanged: plan.mapping_effect.unchanged, missing: plan.mapping_effect.missing }))
console.log('written           =', out.dir)
console.log('readback_ok       =', check.ok)
console.log('jsonl:')
console.log(readFileSync(join(out.dir, 'migrated.jsonl'), 'utf8').trim())
