// dsh-go native asset-rights plugin.
//
// Reads only the files the user picks with the system picker, hashes their bytes,
// and records what the licence text says. It does not crawl directories, does not
// download anything, does not open a socket, and does not decide legality.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { LIMITS, RightsError, buildManifest, buildRecord, hashBytes, summarize, toJsonl, validateManifest } from './rights-core.js'

export const name = 'local-dafeiyu-asset-rights'

const PANEL_ID = 'asset-rights'
const PICK_ID = 'pick-rights'
const IMPORT_ACTION = 'asset-rights-import'
const COPY_LIMIT = 7800

export function dataDirectory(env = process.env, home = homedir()) {
  const dshHome = env.DSH_HOME && env.DSH_HOME.trim() !== '' ? env.DSH_HOME : join(home, '.dsh')
  return join(dshHome, 'dsh-go', 'plugin-data', name)
}

function createState() {
  return { records: [], rejected: [], manifest: null, lastNote: null, busy: false }
}

function decode(bytes) {
  return Buffer.from(bytes).toString('utf8')
}

function toneOf(record) {
  if (record.status === 'hold') return 'warn'
  if (record.license === 'unknown') return 'bad'
  return 'good'
}

function subtitleOf(record) {
  const parts = [record.layer]
  if (record.license === 'multiple') parts.push(record.licenses.join(' / '))
  else if (record.license === 'unknown') parts.push('许可未知')
  else parts.push(record.license)
  if (record.restrictions.length > 0) parts.push(record.restrictions.map((item) => item.id).join(','))
  parts.push((record.hash?.value ?? '').slice(0, 10))
  return parts.join(' · ')
}

/**
 * @param {{ readPickedFile?: (handle: string) => Promise<Uint8Array> }} [options]
 *   readPickedFile is a test seam only: the running bridge supplies its own
 *   reader, and a caller that omits this gets exactly that one.
 */
export function apply(ctx, options = {}) {
  // Resolved once, at apply time: the plugin always writes to the directory its
  // host was started with, not to whatever the environment says later.
  const directory = dataDirectory()
  ctx.inject(['dshGo'], (ctx) => {
    const state = createState()
    const readPickedFile = typeof options.readPickedFile === 'function'
      ? options.readPickedFile
      : (handle) => ctx.dshGo.readPickedFile(handle)

    const locale = (event) => (String(event?.locale ?? '').startsWith('en') ? 'en' : 'zh')
    const say = (event, zh, en) => (locale(event) === 'en' ? en : zh)

    function rebuild() {
      state.manifest = buildManifest({ records: state.records, generatedAt: new Date().toISOString() })
    }

    async function importPicked(value, event) {
      const accepted = []
      state.rejected = []
      for (const file of value.files ?? []) {
        try {
          if ((file.bytes ?? 0) > LIMITS.maxFileBytes) {
            state.rejected.push({ file: file.name, reason: 'over ' + LIMITS.maxFileBytes + ' bytes' })
            continue
          }
          const bytes = await readPickedFile(file.handle)
          if (!(bytes instanceof Uint8Array) || bytes.byteLength > LIMITS.maxFileBytes) {
            state.rejected.push({ file: file.name, reason: 'bytes missing or over the read limit' })
            continue
          }
          const text = decode(bytes)
          accepted.push(buildRecord({ name: file.name, text, hash: await hashBytes(bytes) }))
        } catch (error) {
          state.rejected.push({ file: String(file?.name ?? 'file'), reason: String(error?.message ?? error) })
        }
      }
      if (accepted.length === 0) {
        state.lastNote = say(event, '没有可记录的许可文件：' + (state.rejected[0]?.reason ?? '宿主未返回文件内容'), 'Nothing to record: ' + (state.rejected[0]?.reason ?? 'the host returned no bytes'))
        return false
      }
      // A second pick replaces records for the same file name, so a re-pick is not a duplicate.
      const byName = new Map(state.records.map((record) => [record.file, record]))
      for (const record of accepted) byName.set(record.file, record)
      state.records = [...byName.values()]
      rebuild()
      state.lastNote = say(event, '记录 ' + accepted.length + ' 个文件，其中 ' + state.manifest.holdCount + ' 个待核', 'Recorded ' + accepted.length + ' files, ' + state.manifest.holdCount + ' on hold')
      return true
    }

    ctx.dshGo.panel(PANEL_ID, {
      view(scope, caps) {
        const zh = !String(caps?.locale ?? 'zh').startsWith('en')
        const summary = summarize(state.manifest)
        const children = [
          { type: 'keyValue', items: [
            [zh ? '已记录文件' : 'Files', String(summary.files)],
            [zh ? '待核' : 'On hold', String(summary.holds)],
            [zh ? '许可未知' : 'Unknown licence', String(summary.unknown)],
            [zh ? '多重许可' : 'Multiple licences', String(summary.multiple)],
            [zh ? '非商业限制' : 'Noncommercial', String(summary.noncommercial)],
          ] },
          { type: 'callout', tone: 'info', text: zh ? '只读你选中的文件并计算摘要；不联网、不下载、不递归整盘，也不构成法律意见。' : 'Reads only the files you pick and hashes them. No network, no downloads, no disk crawl, no legal advice.' },
        ]
        const canPick = Array.isArray(caps?.features) && caps.features.includes('files')
        const actions = [{ label: zh ? '选文件' : 'Pick files', action: 'pick', style: 'primary' }]
        if (state.manifest !== null) {
          actions.push({ label: zh ? '导出 JSONL' : 'Export JSONL', action: 'export' })
          actions.push({ label: zh ? '校验清单' : 'Verify', action: 'verify' })
        }
        children.push({ type: 'actions', items: actions.slice(0, 4) })
        if (!canPick) children.push({ type: 'text', tone: 'muted', text: zh ? '当前 App 未协商文件选择能力，选文件按钮不可用。' : 'This app did not negotiate file selection, so Pick files is unavailable.' })
        if (state.records.length > 0) {
          children.push({ type: 'list', items: state.records.slice(0, 40).map((record) => ({
            title: record.file,
            subtitle: subtitleOf(record),
            tone: toneOf(record),
            icon: record.kind === 'image' ? 'image' : record.kind === 'license' ? 'document' : 'bookmark',
          })) })
        } else {
          children.push({ type: 'callout', tone: 'info', text: zh ? '还没有记录。用「选文件」挑 README / LICENSE / NOTICE / manifest。' : 'Nothing recorded yet. Pick README / LICENSE / NOTICE / manifest files.' })
        }
        if (state.rejected.length > 0) {
          children.push({ type: 'text', tone: 'muted', text: zh ? '跳过 ' + state.rejected.length + ' 个文件：' + state.rejected.slice(0, 3).map((item) => item.file + '（' + item.reason + '）').join('；') : state.rejected.length + ' files skipped' })
        }
        if (state.lastNote !== null) children.push({ type: 'text', tone: 'muted', text: state.lastNote })
        return { type: 'stack', title: zh ? '素材许可清单' : 'Asset rights', children }
      },
      data(scope, emit) {
        emit(summarize(state.manifest))
        return () => {}
      },
      actions: {
        async pick() {
          return { type: 'pickFile', action: IMPORT_ACTION, maxFiles: LIMITS.maxFiles }
        },
        async [IMPORT_ACTION](scope, event) {
          const value = event?.value ?? {}
          if (value.status === 'cancelled') return { toast: say(event, '已取消', 'Cancelled') }
          if (value.status !== 'selected') return { toast: say(event, '没有拿到文件', 'No file received') }
          const imported = await importPicked(value, event)
          return { refresh: true, toast: (state.lastNote ?? '').slice(0, 40) }
        },
        async verify(scope, event) {
          const report = validateManifest(state.manifest)
          state.lastNote = report.ok
            ? say(event, '清单结构合法，' + state.manifest.holdCount + ' 个待核仍需人工确认', 'Manifest is valid; ' + state.manifest.holdCount + ' holds still need a human')
            : say(event, '清单有问题：' + report.problems.slice(0, 3).join('；'), 'Manifest problems: ' + report.problems.slice(0, 3).join('; '))
          return { refresh: true, toast: report.ok ? say(event, '清单合法', 'Manifest valid') : say(event, '清单有问题', 'Manifest has problems') }
        },
        async export(scope, event) {
          try {
            if (state.manifest === null) return { toast: say(event, '还没有可导出的记录', 'Nothing to export yet') }
            await mkdir(directory, { recursive: true })
            const jsonl = toJsonl(state.manifest)
            await writeFile(join(directory, 'asset-rights.jsonl'), jsonl + '\n', 'utf8')
            if (jsonl.length <= COPY_LIMIT) return { copy: jsonl, toast: say(event, '已复制 JSONL', 'JSONL copied') }
            return { copy: jsonl.slice(0, COPY_LIMIT), toast: say(event, '完整 JSONL 已写入文件，复制的是前段', 'Full JSONL written; the head was copied') }
          } catch {
            return { toast: say(event, '导出失败', 'Export failed') }
          }
        },
      },
    })

    ctx.dshGo.on(PICK_ID, async (scope, event) => ({ open: 'panel:' + PANEL_ID }))
  })
}

export { PANEL_ID, PICK_ID, IMPORT_ACTION }
