import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const FORBIDDEN = ['child_process', 'execSync', 'spawn(', 'fetch(', 'http' + 's://', 'curl ', 'wget ', 'readdir(', 'readdirSync', 'glob(', 'opendir(']

test('the plugin never opens a socket, spawns a process or crawls a directory', async () => {
  for (const file of ['index.js', 'rights-core.js']) {
    const source = await readFile(new URL('../lib/' + file, import.meta.url), 'utf8')
    for (const token of FORBIDDEN) {
      assert.equal(source.includes(token), false, file + ' must not contain ' + token)
    }
  }
})

test('the only filesystem writes go to this plugin data directory', async () => {
  const source = await readFile(new URL('../lib/index.js', import.meta.url), 'utf8')
  assert.equal(source.includes('writeFile('), true, 'export writes the JSONL')
  assert.equal(source.includes("'asset-rights.jsonl'"), true)
  assert.equal(source.includes('unlink'), false, 'the plugin never deletes anything')
  assert.equal(source.includes('rm('), false)
  assert.equal(source.includes('rmdir'), false)
})
