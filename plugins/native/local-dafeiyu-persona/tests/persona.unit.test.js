import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as plugin from '../lib/index.js'

async function withTemporaryDshHome(run) {
  const previousDshHome = process.env.DSH_HOME
  const temporaryHome = await mkdtemp(join(tmpdir(), 'dafeiyu-persona-test-'))
  process.env.DSH_HOME = temporaryHome

  try {
    await run(temporaryHome)
  } finally {
    if (previousDshHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousDshHome
    await rm(temporaryHome, { recursive: true, force: true })
  }
}

function createFakeHost() {
  let insertHandler
  let panelConfig

  const dshGo = {
    on(event, handler) {
      assert.equal(event, 'persona-insert')
      insertHandler = handler
    },
    panel(id, config) {
      assert.equal(id, 'persona-hub')
      panelConfig = config
    }
  }

  plugin.apply({
    inject(dependencies, setup) {
      assert.deepEqual(dependencies, ['dshGo'])
      setup({ dshGo })
    }
  })

  return {
    insert(scope) {
      assert.equal(typeof insertHandler, 'function')
      return insertHandler(scope)
    },
    get panel() {
      assert.ok(panelConfig)
      return panelConfig
    }
  }
}

test('public apply registers the default persona insert action', async () => {
  await withTemporaryDshHome(async () => {
    const host = createFakeHost()
    const result = await host.insert({ draft: '  帮我查日志  ' })

    assert.equal(result.insert, `${plugin.PERSONAS[0].prompt}\n\n帮我查日志`)
    assert.equal(result.toast, `已插入「${plugin.PERSONAS[0].title}」`)
  })
})

test('switching persona persists across public data and insert actions', async () => {
  await withTemporaryDshHome(async () => {
    const host = createFakeHost()
    const selectedPersona = plugin.PERSONAS[1]
    const result = await host.panel.actions['pick-persona']({}, { value: { value: selectedPersona.id } })
    const emitted = []

    await host.panel.data({}, (data) => emitted.push(data))
    const inserted = await host.insert({ draft: '持续生效' })

    assert.equal(result.patch.activeId, selectedPersona.id)
    assert.equal(emitted[0].activeTitle, selectedPersona.title)
    assert.equal(inserted.insert, `${selectedPersona.prompt}\n\n持续生效`)
  })
})

test('blank draft inserts the active persona sticker and prompt', async () => {
  await withTemporaryDshHome(async () => {
    const host = createFakeHost()
    const result = await host.insert({ draft: '   \n ' })

    assert.equal(result.insert, `${plugin.PERSONAS[0].sticker} ${plugin.PERSONAS[0].prompt}`)
  })
})

test('draft is trimmed and inserted output is capped at 2000 characters', async () => {
  await withTemporaryDshHome(async () => {
    const host = createFakeHost()
    const trimmed = await host.insert({ draft: '  已去除首尾空白  ' })
    const longDraft = await host.insert({ draft: 'x'.repeat(3000) })

    assert.equal(trimmed.insert, `${plugin.PERSONAS[0].prompt}\n\n已去除首尾空白`)
    assert.equal(longDraft.insert.length, 2000)
    assert.ok(longDraft.insert.startsWith(plugin.PERSONAS[0].prompt))
  })
})

test('invalid stored persona falls back to the default persona', async () => {
  await withTemporaryDshHome(async (temporaryHome) => {
    const stateDirectory = join(temporaryHome, 'dsh-go', 'plugin-data', 'local-dafeiyu-persona')
    await mkdir(stateDirectory, { recursive: true })
    await writeFile(join(stateDirectory, 'state.json'), JSON.stringify({ activeId: 'missing-persona' }), 'utf8')

    const host = createFakeHost()
    const emitted = []
    await host.panel.data({}, (data) => emitted.push(data))
    const inserted = await host.insert({ draft: '回退检查' })

    assert.equal(emitted[0].activeId, plugin.PERSONAS[0].id)
    assert.equal(inserted.insert, `${plugin.PERSONAS[0].prompt}\n\n回退检查`)
  })
})
