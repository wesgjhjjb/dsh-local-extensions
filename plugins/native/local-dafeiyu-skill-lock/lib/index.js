// dsh-go native Skill lockfile plugin.
//
// The panel is read-only over Skill directories: it reads SKILL.md frontmatter,
// file sizes and paths, hashes them, and compares against a baseline lockfile.
// It never runs a Skill, never sends Skill text anywhere, and writes only to its
// own state directory under DSH_HOME.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { assignIds, buildLockfile, checksumLines, diffLockfiles, exportLock, validateLockfile } from './lock-core.js'
import { defaultRoots, importManifest, scanRoots } from './scanner.js'

export const name = 'local-dafeiyu-skill-lock'

const PANEL_ID = 'skill-lock'
const ACTION_ID = 'skill-lock-scan'
const COPY_LIMIT = 7800

function stateDirectory(env, home) {
  const dshHome = env.DSH_HOME && env.DSH_HOME.trim() !== '' ? env.DSH_HOME : join(home, '.dsh')
  return join(dshHome, 'dsh-go', 'plugin-data', name)
}

/** Everything the panel renders, kept in memory between taps. */
function createState() {
  return { roots: [], entries: [], skipped: [], scanErrors: [], baseline: null, lock: null, diff: null, lastScanAt: null, lastNote: null }
}

function summarize(state) {
  const conflicts = state.entries.filter((entry) => entry.conflict !== null)
  const unknown = state.entries.filter((entry) => entry.source.kind === 'unknown' || entry.unreadable === true)
  const incompatible = state.entries.filter((entry) => entry.compatibility.missing.length > 0)
  return {
    skills: state.entries.length,
    conflicts: conflicts.length,
    unknown: unknown.length,
    incompatible: incompatible.length,
    drift: state.diff === null ? null : state.diff.summary,
    hasBaseline: state.baseline !== null,
  }
}

function toneOf(entry) {
  if (entry.unreadable === true) return 'bad'
  if (entry.conflict !== null) return 'warn'
  if (entry.compatibility.missing.length > 0) return 'warn'
  return 'good'
}

function subtitleOf(entry) {
  const parts = []
  if (entry.version !== null) parts.push('v' + entry.version)
  if (entry.license !== null) parts.push(entry.license)
  else if (entry.licenseFile !== null) parts.push(entry.licenseFile)
  else parts.push('license 未知')
  parts.push((entry.hash.value ?? '').slice(0, 10))
  if (entry.conflict !== null) parts.push('同名 ×' + entry.conflict.count)
  if (entry.compatibility.missing.length > 0) parts.push('缺 ' + entry.compatibility.missing.join('/'))
  if (entry.unreadable === true) parts.push('无法读取')
  return parts.join(' · ')
}

function driftLines(diff) {
  if (diff === null) return []
  const lines = []
  for (const entry of diff.changed) {
    const fields = entry.fields.map((field) => field.field).join('/')
    lines.push({ title: '变化 ' + entry.id, subtitle: fields + ' · ' + entry.fields.map((field) => String(field.from) + ' → ' + String(field.to)).join('；').slice(0, 90), tone: 'warn', icon: 'refresh' })
  }
  for (const id of diff.added) lines.push({ title: '新增 ' + id, subtitle: '基线里没有这个 Skill', tone: 'info', icon: 'add' })
  for (const id of diff.removed) lines.push({ title: '消失 ' + id, subtitle: '基线里有，这次没扫到', tone: 'warn', icon: 'remove' })
  return lines.slice(0, 30)
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    const state = createState()
    const home = homedir()
    const stateDir = stateDirectory(process.env, home)
    const lockPath = join(stateDir, 'skill-lock.json')

    const locale = (event) => (String(event?.locale ?? '').startsWith('en') ? 'en' : 'zh')
    const say = (event, zh, en) => (locale(event) === 'en' ? en : zh)

    async function readBaseline() {
      try {
        const parsed = JSON.parse(await readFile(lockPath, 'utf8'))
        const checked = validateLockfile(parsed)
        if (checked.ok) {
          state.baseline = parsed
          return { ok: true, problems: [] }
        }
        return { ok: false, problems: checked.problems }
      } catch (error) {
        if (error?.code === 'ENOENT') return { ok: true, problems: [] }
        return { ok: false, problems: [String(error?.message ?? error)] }
      }
    }

    async function writeBaseline(lock) {
      await mkdir(stateDir, { recursive: true })
      await writeFile(lockPath, JSON.stringify(lock, null, 2) + '\n', 'utf8')
      state.baseline = lock
    }

    async function rescan(roots, signal) {
      state.scanErrors = []
      const result = await scanRoots({ roots, signal })
      const assigned = assignIds(result.entries)
      state.roots = result.roots
      state.skipped = result.skipped ?? []
      state.entries = assigned.entries
      state.lastScanAt = new Date().toISOString()
      state.lock = buildLockfile({ entries: state.entries, roots: state.roots, generatedAt: state.lastScanAt })
      state.diff = state.baseline === null ? null : diffLockfiles(state.baseline, state.lock)
      return assigned
    }

    function displayData(zh) {
      const stats = summarize(state)
      const rows = state.entries.slice(0, 50).map((entry) => ({
        title: entry.name ?? '(未命名) ' + (entry.root.split('/').pop() ?? ''),
        subtitle: subtitleOf(entry),
        tone: toneOf(entry),
        icon: entry.conflict !== null ? 'warning' : 'skill',
      }))
      const drift = driftLines(state.diff)
      const driftSummary = state.diff === null ? '' : (zh
        ? '相对基线：新增 ' + state.diff.summary.added + ' · 变化 ' + state.diff.summary.changed + ' · 消失 ' + state.diff.summary.removed
        : 'Versus baseline: added ' + state.diff.summary.added + ', changed ' + state.diff.summary.changed + ', removed ' + state.diff.summary.removed)
      return {
        ...stats,
        summaryItems: [
          [zh ? 'Skill 数' : 'Skills', String(stats.skills)],
          [zh ? '同名冲突' : 'Name conflicts', String(stats.conflicts)],
          [zh ? '来源未知' : 'Unknown source', String(stats.unknown)],
          [zh ? '缺 frontmatter' : 'Missing frontmatter', String(stats.incompatible)],
          [zh ? '基线' : 'Baseline', stats.hasBaseline ? (zh ? '已加载' : 'loaded') : (zh ? '无' : 'none')],
        ],
        rows,
        driftLines: drift,
        driftSummary,
        emptyText: rows.length === 0 ? (zh ? '还没扫描。点「扫描默认目录」，或用输入框上方的「Skill 锁」胶囊触发。' : 'Nothing scanned yet. Tap Scan, or use the Skill lock capsule above the composer.') : '',
        skippedText: state.skipped.length === 0 ? '' : (zh ? '跳过 ' + state.skipped.length + ' 个没有 SKILL.md 的目录' : state.skipped.length + ' directories skipped (no SKILL.md)'),
        lastNote: state.lastNote ?? '',
        statusText: zh ? '扫描完成：' + stats.skills + ' 个 Skill' : 'Scan complete: ' + stats.skills + ' skills',
      }
    }

    const panel = {
      view(scope, caps) {
        const zh = !String(caps?.locale ?? 'zh').startsWith('en')
        const children = [
          { type: 'keyValue', items: { $: 'data.summaryItems' } },
          { type: 'callout', tone: 'info', text: { $: 'data.driftSummary' } },
          { type: 'text', tone: 'muted', text: zh ? '只读：只读取 SKILL.md 与文件列表，计算摘要，不执行任何 Skill 内容。' : 'Read-only: reads SKILL.md and the file list, computes digests, runs nothing.' },
          { type: 'actions', items: [
            { label: zh ? '扫描默认目录' : 'Scan default', action: 'scan', style: 'primary' },
            { label: zh ? '保存为基线' : 'Save baseline', action: 'save' },
            { label: zh ? '校验锁文件' : 'Verify lock', action: 'verify' },
            { label: zh ? '导出' : 'Export', action: 'export' },
          ] },
        ]
        if (Array.isArray(caps?.features) && caps.features.includes('files')) {
          children.push({ type: 'actions', items: [{ label: zh ? '导入 SKILL.md' : 'Import SKILL.md', action: 'pick' }] })
        }
        children.push({ type: 'list', items: { $: 'data.rows' } })
        children.push({ type: 'callout', tone: 'info', text: { $: 'data.emptyText' } })
        children.push({ type: 'list', items: { $: 'data.driftLines' } })
        children.push({ type: 'text', tone: 'muted', text: { $: 'data.skippedText' } })
        children.push({ type: 'text', tone: 'muted', text: { $: 'data.lastNote' } })
        return { type: 'stack', title: zh ? 'Skill 锁文件' : 'Skill lockfile', children }
      },
      data(scope, emit, caps) {
        const zh = !String(caps?.locale ?? 'zh').startsWith('en')
        emit(displayData(zh))
        return () => {}
      },
      actions: {
        scan(scope, event) {
          // Scanning a few hundred Skill directories takes seconds, which is past
          // the 3 s immediate-invoke window. Answer with a deferred result at once.
          const roots = state.roots.length > 0 ? state.roots : defaultRoots()
          const zh = locale(event) !== 'en'
          return {
            pending: { label: zh ? '正在扫描 Skill' : 'Scanning skills', timeoutMs: 45000 },
            result: async (signal) => {
              try {
                const assigned = await rescan(roots, signal)
                state.lastNote = zh ? '已扫描 ' + assigned.entries.length + ' 个 Skill' : 'Scanned ' + assigned.entries.length + ' skills'
                return { patch: displayData(zh), toast: state.lastNote.slice(0, 40) }
              } catch (error) {
                if (error?.aborted === true || signal?.aborted === true) {
                  // Cancelled: leave the last good snapshot alone and say nothing loud.
                  return { toast: zh ? '扫描已取消' : 'Scan cancelled' }
                }
                state.lastNote = (zh ? '扫描失败：' : 'Scan failed: ') + String(error?.message ?? error)
                return { toast: state.lastNote.slice(0, 40) }
              }
            },
          }
        },
        async save(scope, event) {
          try {
            if (state.entries.length === 0) return { toast: say(event, '先扫描再保存基线', 'Scan before saving a baseline') }
            await writeBaseline(state.lock)
            state.diff = diffLockfiles(state.baseline, state.lock)
            state.lastNote = say(event, '基线已保存到 ' + lockPath, 'Baseline saved to ' + lockPath)
            return { refresh: true, toast: say(event, '基线已保存', 'Baseline saved') }
          } catch (error) {
            state.lastNote = say(event, '保存失败：' + String(error?.message ?? error), 'Save failed: ' + String(error?.message ?? error))
            return { refresh: true, toast: state.lastNote.slice(0, 40) }
          }
        },
        async verify(scope, event) {
          const report = validateLockfile(state.lock)
          if (state.baseline === null) await readBaseline()
          if (state.baseline !== null && state.lock !== null) state.diff = diffLockfiles(state.baseline, state.lock)
          state.lastNote = report.ok
            ? say(event, '锁文件结构合法；相对基线的新增/变化/消失见上方。', 'Lock structure is valid; drift versus baseline is shown above.')
            : say(event, '锁文件有问题：' + report.problems.slice(0, 3).join('；'), 'Lock problems: ' + report.problems.slice(0, 3).join('; '))
          return { refresh: true, toast: report.ok ? say(event, '锁文件合法', 'Lock is valid') : say(event, '锁文件有问题', 'Lock has problems') }
        },
        async pick(scope, event) {
          // v1.3 file picker: the app hands back an opaque handle; the bytes are
          // read once, inside this callback, and never cached. The effect needs an
          // explicit type and callback action — the bridge does not expand a bare key.
          return { type: 'pickFile', action: 'skill-lock-import', maxFiles: 2 }
        },
        async 'skill-lock-import'(scope, event) {
          const value = event?.value ?? {}
          if (value.status === 'cancelled') return { toast: say(event, '已取消', 'Cancelled') }
          if (value.status !== 'selected') return { toast: say(event, '没有拿到文件', 'No file received') }
          const imported = []
          for (const file of value.files ?? []) {
            try {
              const bytes = await ctx.dshGo.readPickedFile(file.handle)
              const text = Buffer.from(bytes).toString('utf8')
              imported.push(importManifest({ name: file.name, text, location: file.name }))
            } catch (error) {
              state.scanErrors.push(String(file?.name ?? 'file') + ': ' + String(error?.message ?? error))
            }
          }
          if (imported.length === 0) {
            state.lastNote = say(event, '导入失败：宿主没有返回文件内容', 'Import failed: the host returned no bytes')
            return { refresh: true, toast: say(event, '导入失败', 'Import failed') }
          }
          const assigned = assignIds([...state.entries.filter((entry) => entry.source.kind !== 'file-picker'), ...imported])
          state.entries = assigned.entries
          state.lock = buildLockfile({ entries: state.entries, roots: state.roots, generatedAt: new Date().toISOString() })
          state.diff = state.baseline === null ? null : diffLockfiles(state.baseline, state.lock)
          state.lastNote = say(event, '导入 ' + imported.length + ' 个 SKILL.md（按内容摘要比对）', 'Imported ' + imported.length + ' SKILL.md (content digest)')
          return { refresh: true, toast: state.lastNote.slice(0, 40) }
        },
        async export(scope, event) {
          try {
            if (state.entries.length === 0) return { toast: say(event, '先扫描再导出', 'Scan before exporting') }
            const exported = JSON.stringify(exportLock(state.lock), null, 2)
            await mkdir(stateDir, { recursive: true })
            const exportPath = join(stateDir, 'skill-lock-export.json')
            await writeFile(exportPath, exported + '\n', 'utf8')
            if (exported.length <= COPY_LIMIT) return { copy: exported, toast: say(event, '已复制导出 JSON', 'Exported JSON copied') }
            return { copy: checksumLines(state.lock).slice(0, COPY_LIMIT), toast: say(event, '完整 JSON 已写入文件，复制的是摘要', 'Full JSON written; digest copied') }
          } catch (error) {
            return { toast: say(event, '导出失败', 'Export failed') }
          }
        },
      },
    }
    ctx.dshGo.panel(PANEL_ID, panel)

    // The capsule only opens the panel. It never scans: opening must stay instant
    // even when the Skill roots hold hundreds of directories.
    ctx.dshGo.on(ACTION_ID, async (scope, event) => {
      await readBaseline()
      return { open: 'panel:' + PANEL_ID }
    })
  })
}

export { PANEL_ID, ACTION_ID, stateDirectory, summarize, subtitleOf }
