import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTestKit } from '../../scripts/kit.cjs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const kit = loadTestKit()
const plugin = await import('../lib/index.js')
const { PANEL_ID, PICK_ID, IMPORT_ACTION, dataDirectory } = plugin

const MIT = 'MIT License\n\nCopyright (c) 2026 Someone\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software.'
const CC_BY_NC = 'Creative Commons Attribution-NonCommercial 4.0 International\n\nYou may not use the material for commercial purposes. Attribution required.'

function mount({ bytes = new Map(), home } = {}) {
  const saved = process.env.DSH_HOME
  if (home !== undefined) process.env.DSH_HOME = home
  const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname, caps: { features: ['files'] } })
  plugin.apply(host.ctx, {
    readPickedFile: async (handle) => {
      const value = bytes.get(handle)
      if (value === undefined) throw new Error('no bytes for handle ' + handle)
      return Buffer.from(value, 'utf8')
    },
  })
  if (saved === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = saved
  return host
}

const selected = (files) => ({ status: 'selected', files })

test('the manifest declares one file-backed tool and one panel', async () => {
  const manifestJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.deepEqual(manifestJson.dshGo.capabilities, ['files'])
  assert.equal(manifestJson.dshGo.contributes['composer.tools'].length, 1)
  assert.deepEqual(manifestJson.dshGo.contributes['composer.tools'][0].requires, ['files'])
  assert.equal(manifestJson.dshGo.contributes.panels.length, 1)
})

test('the pick action asks for a file picker only on an explicit gesture', async () => {
  const host = mount()
  const gesture = await host.invoke(PANEL_ID, { action: 'pick', scope: {}, locale: 'zh-CN', userGesture: true })
  assert.deepEqual(gesture.effects, [{ type: 'pickFile', action: IMPORT_ACTION, maxFiles: 4 }])
  assert.deepEqual(gesture.issues, [])
  const noGesture = await host.invoke(PANEL_ID, { action: 'pick', scope: {}, locale: 'zh-CN' })
  assert.equal(noGesture.effects.length, 0)
})

test('picked files are classified, hashed and layered; unknown stays unknown', async () => {
  const host = mount({ bytes: new Map([['h1', MIT], ['h2', CC_BY_NC], ['h3', '']]) })
  const result = await host.invoke(PANEL_ID, {
    action: IMPORT_ACTION, scope: {}, locale: 'zh-CN',
    value: selected([
      { handle: 'h1', name: 'repo/LICENSE', bytes: MIT.length },
      { handle: 'h2', name: 'gallery/PACK.md', bytes: CC_BY_NC.length },
      { handle: 'h3', name: 'assets/whale.png', bytes: 0 },
    ]),
  })
  assert.deepEqual(result.issues, [])
  const view = await host.view(PANEL_ID, {})
  const flat = JSON.stringify(view.view)
  assert.match(flat, /repo\/LICENSE/)
  assert.match(flat, /许可未知/, 'the empty asset is reported as unknown')
  assert.match(flat, /noncommercial/, 'the noncommercial restriction is surfaced')
})

test('an oversized file is skipped with a reason instead of being read', async () => {
  const host = mount({ bytes: new Map([['big', 'x']]) })
  const tooBig = 300 * 1024
  await host.invoke(PANEL_ID, {
    action: IMPORT_ACTION, scope: {}, locale: 'zh-CN',
    value: selected([{ handle: 'big', name: 'LICENSE', bytes: tooBig }]),
  })
  const view = await host.view(PANEL_ID, {})
  assert.match(JSON.stringify(view.view), /跳过 1 个文件/)
})

test('a wrong or unreadable file is rejected and named, not silently dropped', async () => {
  const host = mount({ bytes: new Map() })
  await host.invoke(PANEL_ID, {
    action: IMPORT_ACTION, scope: {}, locale: 'zh-CN',
    value: selected([{ handle: 'missing', name: 'LICENSE', bytes: 10 }]),
  })
  const view = await host.view(PANEL_ID, {})
  assert.match(JSON.stringify(view.view), /没有可记录的许可文件/)
})

test('re-picking the same file replaces its record instead of duplicating it', async () => {
  const bytes = new Map([['h1', MIT]])
  const host = mount({ bytes })
  const send = () => host.invoke(PANEL_ID, { action: IMPORT_ACTION, scope: {}, locale: 'zh-CN', value: selected([{ handle: 'h1', name: 'LICENSE', bytes: MIT.length }]) })
  await send()
  await send()
  const view = await host.view(PANEL_ID, {})
  const list = view.view.children.find((child) => child.type === 'list')
  assert.equal(list.items.length, 1)
})

test('export writes JSONL under DSH_HOME and copies it back', async () => {
  const home = await mkdtemp(join(tmpdir(), 'asset-rights-'))
  try {
    const host = mount({ bytes: new Map([['h1', MIT]]), home })
    await host.invoke(PANEL_ID, { action: IMPORT_ACTION, scope: {}, locale: 'zh-CN', value: selected([{ handle: 'h1', name: 'LICENSE', bytes: MIT.length }]) })
    const exported = await host.invoke(PANEL_ID, { action: 'export', scope: {}, locale: 'zh-CN' })
    assert.deepEqual(exported.issues, [])
    const copy = exported.effects.find((effect) => effect.type === 'copy')
    assert.ok(copy, 'export copies the JSONL')
    const line = JSON.parse(copy.text.split('\n')[0])
    assert.equal(line.file, 'LICENSE')
    assert.match(line.hash.value, /^[0-9a-f]{64}$/)
    assert.equal(line.layer, 'code-or-package')
    const written = await readFile(join(dataDirectory({ DSH_HOME: home }, '/nonexistent'), 'asset-rights.jsonl'), 'utf8')
    assert.equal(written.trim(), copy.text.trim())
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

test('the panel explains the boundary and never claims a legal verdict', async () => {
  const host = mount({ bytes: new Map([['h1', MIT]]) })
  const view = await host.view(PANEL_ID, {})
  const flat = JSON.stringify(view.view)
  assert.match(flat, /不联网、不下载、不递归整盘，也不构成法律意见/)
  assert.doesNotMatch(flat, /合法|违法|侵权|approved/)
})

test('dataDirectory stays under DSH_HOME', () => {
  assert.equal(dataDirectory({ DSH_HOME: '/custom/dsh' }, '/home/u'), '/custom/dsh/dsh-go/plugin-data/local-dafeiyu-asset-rights')
  assert.equal(dataDirectory({}, '/home/u'), '/home/u/.dsh/dsh-go/plugin-data/local-dafeiyu-asset-rights')
})
