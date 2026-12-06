// dsh-go native memory migration planner.
//
// The panel is read-only over whatever the user explicitly picks in the system
// file picker: it sniffs the format, keeps every record verbatim with its own
// hashes, reports duplicates and unknowns, applies only the field mapping the
// user names, and writes the reversible JSONL (plus manifest and rollback list)
// into this plugin's own plugin-data directory. It never runs imported content,
// never fetches anything, and never opens a source file for writing.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { inventoryFile, planDryRun, applyMapping, TARGET_FIELDS, LIMITS } from './inventory-core.js'
import { buildRunArtifacts, pluginDataDirectory, verifyRun, writeRun } from './plan-store.js'

export const name = 'local-dafeiyu-memory-interchange'

const PANEL_ID = 'memory-plan'
const ACTION_ID = 'memory-plan-pick'
const PICK_ACTION = 'memory-plan-import'
const MAX_FIELD_CHOICES = 7

function createState() {
  return {
    inventory: [],
    plan: null,
    mapped: null,
    artifacts: null,
    lastRun: null,
    lastNote: null,
    // No mapping until the user picks one: a default would be a guess.
    mapping: {},
    availableFields: [],
    pickedAt: null,
  }
}

function summarize(state) {
  return {
    files: state.inventory.length,
    records: state.inventory.reduce((sum, file) => sum + (file.records?.length ?? 0), 0),
    mapped: state.plan?.counts?.mapped ?? 0,
    candidate: state.plan?.counts?.candidate ?? 0,
    conflict: state.plan?.counts?.conflict ?? 0,
    invalid: state.plan?.counts?.invalid ?? 0,
    unmapped: state.plan?.counts?.unmapped ?? 0,
    duplicates: state.plan?.counts?.duplicates ?? 0,
    changed: state.plan?.mapping_effect?.changed ?? 0,
    collisions: state.plan?.mapping_effect?.collisions?.length ?? 0,
  }
}

function fileRows(state, zh) {
  const rows = []
  for (const file of state.inventory) {
    rows.push({
      title: file.name,
      subtitle: [file.format, String(file.records?.length ?? 0) + (zh ? ' 条' : ' rec'), (file.file_sha256 ?? '').slice(0, 12), String(file.bytes) + ' B'].join(' · '),
      tone: (file.errors?.length ?? 0) > 0 ? 'warn' : 'good',
      icon: 'file',
    })
    for (const error of (file.errors ?? []).slice(0, 2)) {
      rows.push({ title: (zh ? '解析问题 ' : 'Parse issue ') + file.name, subtitle: String(error.reason).slice(0, 80), tone: 'bad', icon: 'warning' })
    }
    for (const conflict of (file.conflicts ?? []).slice(0, 2)) {
      rows.push({ title: (zh ? '同 id 冲突 ' : 'Same id conflict ') + String(conflict.source_record_id), subtitle: zh ? '保留 ' + conflict.records + ' 条并列，不合并' : conflict.records + ' kept side by side', tone: 'warn', icon: 'warning' })
    }
    for (const duplicate of (file.duplicate_candidates ?? []).slice(0, 2)) {
      rows.push({ title: zh ? '同内容不同 id' : 'Same content, different id', subtitle: duplicate.ids.join(' / ').slice(0, 80), tone: 'info', icon: 'copy' })
    }
  }
  return rows.slice(0, 40)
}

function previewRows(state) {
  return (state.plan?.preview ?? []).slice(0, 15).map((row) => ({
    title: (row.source_record_id ?? row.stable_id ?? '(no id)') + ' · ' + row.status,
    subtitle: row.content_preview.replace(/\s+/g, ' ').slice(0, 60) + ' · ' + row.content_sha256.slice(0, 10),
    tone: row.status === 'conflict' ? 'warn' : row.status === 'unmapped' ? 'bad' : 'info',
  }))
}

function fieldChoices(state, target, zh) {
  const current = state.mapping[target] ?? ''
  const fields = state.availableFields.slice(0, MAX_FIELD_CHOICES - 1)
  return [{ label: zh ? '不映射' : 'none', value: '' }]
    .concat(fields.map((field) => ({ label: field === current ? '● ' + field : field, value: field })))
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    const state = createState()
    const dataDir = pluginDataDirectory(process.env, homedir(), name)

    const locale = (event) => (String(event?.locale ?? '').startsWith('en') ? 'en' : 'zh')
    const say = (event, zh, en) => (locale(event) === 'en' ? en : zh)

    function replan() {
      state.plan = planDryRun({ inventory: state.inventory, mapping: state.mapping, now: new Date().toISOString() })
      state.mapped = applyMapping({ inventory: state.inventory, mapping: state.mapping })
      state.artifacts = buildRunArtifacts({ inventory: state.inventory, plan: state.plan, mapping: state.mapping, mapped: state.mapped })
    }

    const panel = {
      view(scope, caps) {
        const zh = !String(caps?.locale ?? 'zh').startsWith('en')
        const stats = summarize(state)
        const children = []

        children.push({
          type: 'keyValue',
          items: [
            [zh ? '文件' : 'Files', String(stats.files)],
            [zh ? '记录' : 'Records', String(stats.records)],
            [zh ? '可映射' : 'Mapped', String(stats.mapped)],
            [zh ? '同义候选' : 'Candidates', String(stats.candidate)],
            [zh ? '同 id 冲突' : 'Conflicts', String(stats.conflict)],
            [zh ? '解析失败' : 'Invalid', String(stats.invalid)],
            [zh ? '未映射' : 'Unmapped', String(stats.unmapped)],
            [zh ? '重复候选' : 'Duplicates', String(stats.duplicates)],
          ],
        })

        children.push({
          type: 'callout',
          tone: 'info',
          text: zh
            ? '只读盘点：文件由你在系统选择器里逐个选。不扫描目录、不联网、不执行导入内容、不改写源文件。'
            : 'Read-only: you pick each file. No directory scan, no network, no executing imported content, no source writes.',
        })

        const features = Array.isArray(caps?.features) ? caps.features : []
        if (features.includes('files')) {
          children.push({ type: 'actions', items: [{ label: zh ? '选择文件' : 'Pick files', action: 'pick', style: 'primary' }] })
        } else {
          children.push({ type: 'callout', tone: 'warn', text: zh ? '这个 App 版本没有文件选择器，读不到你的导出文件。' : 'This app version has no file picker.' })
        }
        children.push({
          type: 'actions',
          items: [
            { label: zh ? '重算' : 'Recompute', action: 'plan' },
            { label: zh ? '写入 JSONL' : 'Write', action: 'write' },
            { label: zh ? '清除' : 'Clear', action: 'clear' },
          ],
        })

        // Mapping is explicit: one option list per target, filled from the fields
        // actually present in the picked files. Nothing is inferred from a name.
        children.push({ type: 'text', style: { weight: 'bold' }, text: zh ? '字段映射（只按你选的字段取）' : 'Field mapping (only what you pick)' })
        children.push({
          type: 'keyValue',
          items: TARGET_FIELDS.filter((target) => TARGET_FIELDS.indexOf(target) < 2).map((target) => [target, state.mapping[target] === undefined ? (zh ? '未指定' : 'unset') : String(state.mapping[target])]),
        })
        if (state.inventory.length > 0) {
          children.push({ type: 'options', id: 'mapContent', options: fieldChoices(state, 'content', zh), selected: state.mapping.content ?? '' })
          children.push({ type: 'options', id: 'mapId', options: fieldChoices(state, 'id', zh), selected: state.mapping.id ?? '' })
        }
        for (const collision of state.plan?.mapping_effect?.collisions ?? []) {
          children.push({ type: 'callout', tone: 'warn', text: (zh ? '同源多目标：' : 'One source, several targets: ') + collision.source_field + ' → ' + collision.targets.join('/') })
        }
        for (const refused of state.plan?.mapping_effect?.refused ?? []) {
          children.push({ type: 'callout', tone: 'warn', text: (zh ? '已拒绝目标字段：' : 'Refused target: ') + refused.target })
        }

        const rows = fileRows(state, zh)
        if (rows.length > 0) children.push({ type: 'list', items: rows })
        else children.push({ type: 'callout', tone: 'info', text: zh ? '还没选文件。点上面的「选择文件」。' : 'No files yet. Tap Pick files.' })

        if (state.plan !== null) {
          children.push({
            type: 'callout',
            tone: state.plan.counts.conflict + state.plan.counts.invalid > 0 ? 'warn' : 'good',
            text: zh
              ? 'dry-run：可映射 ' + state.plan.counts.mapped + ' · 同义候选 ' + state.plan.counts.candidate + ' · 冲突 ' + state.plan.counts.conflict + ' · 未映射 ' + state.plan.counts.unmapped + ' · 解析失败 ' + state.plan.counts.invalid
              : 'Dry run: mapped ' + state.plan.counts.mapped + ', candidates ' + state.plan.counts.candidate + ', conflicts ' + state.plan.counts.conflict + ', unmapped ' + state.plan.counts.unmapped + ', invalid ' + state.plan.counts.invalid,
          })
          if (state.plan.mapping_effect) {
            children.push({
              type: 'text',
              tone: 'muted',
              text: (zh ? '映射生效：' : 'Mapping: ') + (zh ? '改动 ' : 'changed ') + state.plan.mapping_effect.changed + (zh ? ' 格 · 未变 ' : ' / unchanged ') + state.plan.mapping_effect.unchanged + (zh ? ' 格 · 源字段缺失 ' : ' / source-missing ') + state.plan.mapping_effect.missing,
            })
          }
        }
        const preview = previewRows(state)
        if (preview.length > 0) children.push({ type: 'list', items: preview })
        if (state.lastRun !== null) {
          children.push({ type: 'keyValue', items: [[zh ? '上次输出目录' : 'Last output', state.lastRun.dir], [zh ? '写入文件数' : 'Files written', String(state.lastRun.written.length)]] })
        }
        if (state.lastNote !== null) children.push({ type: 'text', tone: 'muted', text: state.lastNote })
        return { type: 'stack', title: zh ? '记忆迁移计划' : 'Memory plan', children }
      },
      data(scope, emit) {
        emit(summarize(state))
        return () => {}
      },
      actions: {
        async pick() {
          // v1.3 picker: handles only, bytes read once inside the callback below.
          return { type: 'pickFile', action: PICK_ACTION, maxFiles: LIMITS.maxFiles }
        },
        async mapContent(scope, event) {
          const value = event?.value?.value
          if (typeof value !== 'string') return { toast: say(event, '没有拿到选择', 'No selection') }
          if (value === '') delete state.mapping.content
          else state.mapping.content = value
          replan()
          return { refresh: true, toast: say(event, 'content 取 ' + (value === '' ? '不映射' : value), 'content from ' + (value === '' ? 'none' : value)) }
        },
        async mapId(scope, event) {
          const value = event?.value?.value
          if (typeof value !== 'string') return { toast: say(event, '没有拿到选择', 'No selection') }
          if (value === '') delete state.mapping.id
          else state.mapping.id = value
          replan()
          return { refresh: true, toast: say(event, 'id 取 ' + (value === '' ? '不映射' : value), 'id from ' + (value === '' ? 'none' : value)) }
        },
        async [PICK_ACTION](scope, event) {
          const value = event?.value ?? {}
          if (value.status === 'cancelled') return { toast: say(event, '已取消', 'Cancelled') }
          if (value.status !== 'selected') return { toast: say(event, '没有拿到文件', 'No file received') }
          const next = []
          const failures = []
          for (const file of (value.files ?? []).slice(0, LIMITS.maxFiles)) {
            try {
              const bytes = await ctx.dshGo.readPickedFile(file.handle)
              const buffer = Buffer.from(bytes)
              if (buffer.byteLength > LIMITS.maxFileBytes) {
                failures.push((file?.name ?? 'file') + '：超过 ' + Math.round(LIMITS.maxFileBytes / 1024 / 1024) + ' MiB 上限，未读取')
                continue
              }
              next.push(inventoryFile({ name: file.name, text: buffer.toString('utf8'), location: file.name, bytes: buffer.byteLength }))
            } catch (error) {
              failures.push(String(file?.name ?? 'file') + '：' + String(error?.message ?? error).slice(0, 120))
            }
          }
          if (next.length === 0) {
            state.lastNote = failures.join('；').slice(0, 300) || say(event, '没有读到可用文件', 'No usable file')
            return { refresh: true, toast: say(event, '导入失败', 'Import failed') }
          }
          state.inventory = next
          state.pickedAt = new Date().toISOString()
          state.availableFields = [...new Set(next.flatMap((file) => file.surface_fields ?? []))].sort().slice(0, 24)
          replan()
          state.lastNote = failures.length > 0 ? failures.join('；').slice(0, 300) : say(event, '已只读读取 ' + next.length + ' 个文件', 'Read ' + next.length + ' files read-only')
          return { refresh: true, toast: say(event, '已盘点 ' + next.length + ' 个文件', 'Inventoried ' + next.length + ' files') }
        },
        async plan(scope, event) {
          if (state.inventory.length === 0) return { toast: say(event, '先选文件', 'Pick files first') }
          replan()
          return { refresh: true, toast: say(event, '已重算 dry-run', 'Dry run recomputed') }
        },
        async write(scope, event) {
          if (state.inventory.length === 0) return { toast: say(event, '先选文件', 'Pick files first') }
          try {
            if (state.plan === null || state.artifacts === null) replan()
            const written = await writeRun({ root: dataDir, artifacts: state.artifacts })
            const verified = await verifyRun({ dir: written.dir, artifacts: state.artifacts })
            state.lastRun = { dir: written.dir, written: written.written, verified }
            state.lastNote = say(event, '已写入 ' + written.written.length + ' 个文件：' + written.dir, 'Wrote ' + written.written.length + ' files: ' + written.dir)
            return { refresh: true, toast: verified.ok ? say(event, '已写入并回读一致', 'Written, read-back matched') : say(event, '已写入，回读不一致', 'Written, read-back differs') }
          } catch (error) {
            state.lastNote = say(event, '写入失败：' + String(error?.message ?? error), 'Write failed: ' + String(error?.message ?? error))
            return { refresh: true, toast: say(event, '写入失败', 'Write failed') }
          }
        },
        async clear(scope, event) {
          state.inventory = []
          state.availableFields = []
          state.plan = null
          state.mapped = null
          state.artifacts = null
          state.lastNote = say(event, '已清除本次选择（已写入的输出不受影响）', 'Cleared this selection (written output is untouched)')
          return { refresh: true, toast: say(event, '已清除', 'Cleared') }
        },
      },
    }
    ctx.dshGo.panel(PANEL_ID, panel)

    ctx.dshGo.on(ACTION_ID, async () => {
      if (state.inventory.length > 0) replan()
      return { open: 'panel:' + PANEL_ID }
    })
  })
}

export { PANEL_ID, ACTION_ID, PICK_ACTION, summarize, createState, dataDirFor }

function dataDirFor(env = process.env, home = homedir()) {
  return pluginDataDirectory(env, home, name)
}
