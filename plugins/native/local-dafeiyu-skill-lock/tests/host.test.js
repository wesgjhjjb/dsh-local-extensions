import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTestKit } from '../../scripts/kit.cjs'
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const kit = loadTestKit()

const plugin = await import('../lib/index.js')
const { stateDirectory, summarize, PANEL_ID, ACTION_ID } = plugin

const manifest = (name, extra = '') => ['---', 'name: ' + name, 'description: Skill ' + name, extra, '---', '', '# ' + name, ''].filter((line) => line !== '').join('\n')

async function fixture(layout) {
  const root = await mkdtemp(join(tmpdir(), 'lock-host-'))
  for (const [relative, content] of Object.entries(layout)) {
    const absolute = join(root, relative)
    await mkdir(join(absolute, '..'), { recursive: true })
    await writeFile(absolute, content, 'utf8')
  }
  return root
}

async function mount(caps) {
  const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname, caps })
  plugin.apply(host.ctx)
  return host
}

test('the manifest declares exactly one capsule and one panel', async () => {
  const manifestJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(manifestJson.dshGo.v, 1)
  assert.equal(manifestJson.dshGo.contributes['composer.actions'].length, 1)
  assert.equal(manifestJson.dshGo.contributes.panels.length, 1)
  assert.equal(manifestJson.name, 'local-dafeiyu-skill-lock')
})

test('apply registers the capsule handler and the panel through the bridge', async () => {
  const host = await mount()
  const contributions = host.contributions()
  assert.equal(contributions.issues.filter((issue) => issue.severity === 'error').length, 0)
  assert.equal(typeof host.ctx.get('dshGo'), 'object')
  assert.ok(host.ctx.get('dshGo'))
})

test('the panel renders a valid view before and after a scan', async () => {
  const host = await mount()
  const empty = await host.view(PANEL_ID, {})
  assert.equal(empty.view.type, 'stack')
  assert.equal(empty.stats.nodes > 0, true)

  const root = await fixture({ 'demo/SKILL.md': manifest('demo-skill'), 'demo/LICENSE': 'MIT' })
  try {
    const result = await host.invoke(ACTION_ID, { scope: {}, locale: 'zh-CN' })
    assert.deepEqual(result.issues.filter((issue) => issue.severity === 'error'), [])
    assert.equal(result.effects.length > 0, true, 'the capsule answers with an open/toast effect')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('summary counts conflicts, unknown sources and missing frontmatter', () => {
  const entries = [
    { name: 'a', conflict: { name: 'a', count: 2 }, unreadable: false, source: { kind: 'local-directory' }, compatibility: { missing: [] } },
    { name: 'a', conflict: { name: 'a', count: 2 }, unreadable: false, source: { kind: 'unknown' }, compatibility: { missing: [] } },
    { name: null, conflict: null, unreadable: true, source: { kind: 'unknown' }, compatibility: { missing: ['name'] } },
  ]
  const summary = summarize({ entries, diff: null, baseline: null })
  assert.equal(summary.skills, 3)
  assert.equal(summary.conflicts, 2)
  assert.equal(summary.unknown, 2)
  assert.equal(summary.incompatible, 1)
  assert.equal(summary.hasBaseline, false)
})

test('the picker answers with a pickFile effect only on an explicit gesture', async () => {
  // The picker exists only after the app negotiates the files capability.
  const host = await mount({ features: ['files'] })
  const gesture = await host.invoke(PANEL_ID, { action: 'pick', scope: {}, locale: 'zh-CN', userGesture: true })
  assert.deepEqual(gesture.issues, [])
  assert.deepEqual(gesture.effects, [{ type: 'pickFile', action: 'skill-lock-import', maxFiles: 2 }])

  // Without a gesture the bridge must refuse the selection instead of opening a picker.
  const noGesture = await host.invoke(PANEL_ID, { action: 'pick', scope: {}, locale: 'zh-CN' })
  assert.equal(noGesture.effects.length, 0)
  assert.ok(noGesture.issues.some((issue) => String(issue.message).includes('user gesture')), 'a picker without a gesture is an issue, not a silent no-op')

  // The import callback is registered on the panel, so the app's result can land.
  const imported = await host.invoke(PANEL_ID, {
    action: 'skill-lock-import', scope: {}, locale: 'zh-CN',
    value: { status: 'selected', files: [] },
  })
  assert.deepEqual(imported.issues, [])
})

test('an app without the files capability sees no import button at all', async () => {
  const host = await mount()
  const view = await host.view(PANEL_ID, {})
  assert.equal(JSON.stringify(view.view).includes('导入 SKILL.md'), false, 'no import row without negotiation')
})

test('an app with the files capability sees exactly one import button', async () => {
  const host = await mount({ features: ['files'] })
  const view = await host.view(PANEL_ID, {})
  assert.equal(JSON.stringify(view.view).includes('导入 SKILL.md'), true)
})

test('the manifest declares the files capability the picker depends on', async () => {
  const manifestJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.deepEqual(manifestJson.dshGo.capabilities, ['files'])
})

test('state lives under DSH_HOME, outside any Skill root', () => {
  assert.equal(stateDirectory({ DSH_HOME: '/custom/dsh' }, '/home/u'), '/custom/dsh/dsh-go/plugin-data/local-dafeiyu-skill-lock')
  assert.equal(stateDirectory({}, '/home/u'), '/home/u/.dsh/dsh-go/plugin-data/local-dafeiyu-skill-lock')
})

test('the capsule opens the panel without scanning', async () => {
  const host = await mount({ features: ['files'] })
  const started = Date.now()
  const result = await host.invoke('skill-lock-scan', { scope: {}, locale: 'zh-CN' })
  const elapsed = Date.now() - started
  assert.deepEqual(result.effects.filter((effect) => effect.type === 'open'), [{ type: 'open', page: 'panel:skill-lock' }])
  assert.equal(result.pending, undefined, 'the capsule never starts a deferred scan')
  assert.equal(elapsed < 500, true, 'the capsule answers immediately')
})

test('the Scan action answers pending and the refreshed view shows the completed scan', async () => {
  const root = await fixture({ 'demo/SKILL.md': manifest('patch-visible-skill') })
  const originalRoots = process.env.DSH_SKILL_LOCK_ROOTS
  process.env.DSH_SKILL_LOCK_ROOTS = root
  try {
    const host = await mount({ features: ['files'] })
    const started = Date.now()
    const result = await host.invoke(PANEL_ID, { action: 'scan', scope: {}, locale: 'zh-CN' })
    const elapsed = Date.now() - started
    assert.ok(result.pending, 'invoke returns a pending handle instead of blocking')
    assert.equal(typeof result.pending.id, 'string')
    assert.equal(result.pending.timeoutMs, 45000)
    assert.equal(elapsed < 500, true, 'invoke returns well before the scan finishes')
    assert.deepEqual(result.effects, [], 'a pending invoke carries no immediate effects')

    const settled = await result.settled
    assert.equal(settled.t, 'done')
    const kinds = settled.effects.map((effect) => effect.type).sort()
    assert.deepEqual(kinds, ['patch', 'toast'], 'a deferred result may only toast/patch')
    assert.equal(settled.effects.some((effect) => effect.type === 'open'), false, 'deferred results must never open a panel')
    const patched = settled.effects.find((effect) => effect.type === 'patch').data
    assert.equal(patched.skills, 1)
    assert.equal(patched.rows.some((row) => row.title === 'patch-visible-skill'), true, 'the patch must carry rows that the view binds to')
    assert.ok(Array.isArray(patched.driftLines))
    assert.deepEqual(Object.keys(patched).sort(), ['conflicts', 'drift', 'driftLines', 'driftSummary', 'emptyText', 'hasBaseline', 'incompatible', 'lastNote', 'rows', 'skills', 'skippedText', 'statusText', 'summaryItems', 'unknown'])

    // The app re-subscribes to the panel data after the patch. The data feed must
    // now expose the row and summary that the view binds to.
    const feed = host.subscribe(PANEL_ID, {})
    await feed.settled
    assert.equal(feed.data.skills, 1)
    assert.equal(feed.data.rows.some((row) => row.title === 'patch-visible-skill'), true)
    const refreshed = await host.view(PANEL_ID, {})
    assert.match(JSON.stringify(refreshed.view), /data\.rows/)
  } finally {
    if (originalRoots === undefined) delete process.env.DSH_SKILL_LOCK_ROOTS
    else process.env.DSH_SKILL_LOCK_ROOTS = originalRoots
    await rm(root, { recursive: true, force: true })
  }
})

test('cancelling the pending scan aborts it without a settlement effect', async () => {
  const host = await mount({ features: ['files'] })
  const result = await host.invoke('skill-lock', { action: 'scan', scope: {}, locale: 'zh-CN' })
  result.cancel()
  const settled = await result.settled
  assert.equal(settled.t, 'void')
  assert.equal(settled.reason, 'cancelled')
})
