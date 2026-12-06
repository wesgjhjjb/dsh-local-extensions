import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTestKit } from '../../scripts/kit.cjs'
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const kit = loadTestKit()
const plugin = await import('../lib/index.js')
const { PANEL_ID } = plugin

const manifest = (name, version = '1.0.0') => ['---', 'name: ' + name, 'description: Skill ' + name, 'version: ' + version, 'license: MIT', '---', '', '# ' + name, ''].join('\n')

async function fixture(layout) {
  const root = await mkdtemp(join(tmpdir(), 'lock-e2e-'))
  for (const [relative, content] of Object.entries(layout)) {
    const absolute = join(root, relative)
    await mkdir(join(absolute, '..'), { recursive: true })
    await writeFile(absolute, content, 'utf8')
  }
  return root
}

function mount(envHome) {
  const saved = process.env.DSH_HOME
  process.env.DSH_HOME = envHome
  const host = kit.createTestHost({ dir: new URL('..', import.meta.url).pathname })
  plugin.apply(host.ctx)
  if (saved === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = saved
  return host
}

test('a real scan, a saved baseline and a modified Skill produce hash drift on the next scan', async () => {
  const skillRoot = await fixture({ 'demo/SKILL.md': manifest('demo-skill'), 'demo/LICENSE': 'MIT' })
  const home = await mkdtemp(join(tmpdir(), 'lock-state-'))
  try {
    process.env.DSH_SKILL_LOCK_ROOTS = skillRoot
    const host = mount(home)
    const scan = await host.invoke('skill-lock-scan', { scope: {}, locale: 'zh-CN' })
    assert.deepEqual(scan.issues.filter((issue) => issue.severity === 'error'), [])
    const firstScan = await host.invoke(PANEL_ID, { action: 'scan', scope: {}, locale: 'zh-CN' })
    assert.ok(firstScan.pending)
    assert.equal((await firstScan.settled).t, 'done')

    // The capsule opens the panel; the panel's actions do the state work.
    const saved = await host.invoke(PANEL_ID, { action: 'save', scope: {}, locale: 'zh-CN' })
    assert.deepEqual(saved.issues, [])
    const lockFile = join(home, 'dsh-go', 'plugin-data', 'local-dafeiyu-skill-lock', 'skill-lock.json')
    const lock = JSON.parse(await readFile(lockFile, 'utf8'))
    assert.equal(lock.kind, 'dafeiyu-skill-lock')
    assert.equal(lock.entryCount, 1)
    assert.match(lock.entries[0].hash.value, /^[0-9a-f]{64}$/)

    await writeFile(join(skillRoot, 'demo', 'SKILL.md'), manifest('demo-skill', '2.0.0'), 'utf8')
    const rescanned = await host.invoke(PANEL_ID, { action: 'scan', scope: {}, locale: 'zh-CN' })
    assert.deepEqual(rescanned.issues, [])
    assert.ok(rescanned.pending, 'scan answers with a deferred result')
    assert.equal((await rescanned.settled).t, 'done', 'the deferred scan settles before the view is read')
    const feed = host.subscribe(PANEL_ID, {})
    await feed.settled
    assert.match(feed.data.driftSummary, /相对基线/, 'panel data reports drift after the baseline exists')
    assert.match(JSON.stringify(feed.data.driftLines), /变化 demo-skill/)
    const view = await host.view(PANEL_ID, {})
    assert.match(JSON.stringify(view.view), /data\.driftSummary/, 'view binds to the deferred patch data')
  } finally {
    delete process.env.DSH_SKILL_LOCK_ROOTS
    await rm(skillRoot, { recursive: true, force: true })
    await rm(home, { recursive: true, force: true })
  }
})

test('a corrupt baseline file is rejected instead of trusted', async () => {
  const home = await mkdtemp(join(tmpdir(), 'lock-bad-'))
  try {
    const stateDir = join(home, 'dsh-go', 'plugin-data', 'local-dafeiyu-skill-lock')
    await mkdir(stateDir, { recursive: true })
    await writeFile(join(stateDir, 'skill-lock.json'), '{"kind":"wrong"}', 'utf8')
    const host = mount(home)
    const verify = await host.invoke(PANEL_ID, { action: 'verify', scope: {}, locale: 'zh-CN' })
    assert.deepEqual(verify.issues, [])
    const view = await host.view(PANEL_ID, {})
    assert.match(JSON.stringify(view.view), /锁文件|Skill 数/)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

test('a same-byte-length version edit shows up as one changed entry, not zero', async () => {
  const body = (version) => ['---', 'name: drift-skill', 'description: demo', 'version: ' + version, '---', '', 'body', ''].join('\n')
  const before = body('1.0')
  const after = body('1.1')
  assert.equal(Buffer.byteLength(before, 'utf8'), Buffer.byteLength(after, 'utf8'))
  const skillRoot = await fixture({ 'drift/SKILL.md': before })
  const home = await mkdtemp(join(tmpdir(), 'lock-samesize-'))
  process.env.DSH_SKILL_LOCK_ROOTS = skillRoot
  try {
    const host = mount(home)
    const initialScan = await host.invoke(PANEL_ID, { action: 'scan', scope: {}, locale: 'zh-CN' })
    assert.ok(initialScan.pending)
    assert.equal((await initialScan.settled).t, 'done')
    const baselineSave = await host.invoke(PANEL_ID, { action: 'save', scope: {}, locale: 'zh-CN' })
    assert.equal(baselineSave.effects.length > 0, true)
    await writeFile(join(skillRoot, 'drift', 'SKILL.md'), after, 'utf8')
    const scan = await host.invoke(PANEL_ID, { action: 'scan', scope: {}, locale: 'zh-CN' })
    assert.deepEqual(scan.issues, [])
    const settled = await scan.settled
    assert.equal(settled.t, 'done')
    const feed = host.subscribe(PANEL_ID, {})
    await feed.settled
    assert.match(feed.data.driftSummary, /相对基线/)
    assert.match(JSON.stringify(feed.data.driftLines), /变化 drift-skill/, 'the drift must be reported')
    const lock = JSON.parse(await readFile(join(home, 'dsh-go', 'plugin-data', 'local-dafeiyu-skill-lock', 'skill-lock.json'), 'utf8'))
    const saved = JSON.parse(await readFile(join(home, 'dsh-go', 'plugin-data', 'local-dafeiyu-skill-lock', 'skill-lock-export.json'), 'utf8').catch(() => 'null')) ?? null
    assert.equal(lock.entries[0].version, '1.0', 'the baseline keeps the old version until saved again')
    assert.equal(saved, null, 'no export file until Export is tapped')
  } finally {
    delete process.env.DSH_SKILL_LOCK_ROOTS
    await rm(skillRoot, { recursive: true, force: true })
    await rm(home, { recursive: true, force: true })
  }
})
