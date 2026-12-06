import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { loadTestKit } from './kit.cjs'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const contracts = new Set([
  'local-team-board/test/behavior.test.mjs',
  'local-skill-diagnostics/tests/host.test.js',
  'local-presend-redact/tests/host.test.js',
  'local-dafeiyu-persona/tests/persona.test.js',
  'local-dafeiyu-asset-rights/tests/host.test.js',
  'local-dafeiyu-manifest-audit/tests/host.test.js',
  'local-dafeiyu-memory-interchange/tests/host.test.js',
  'local-dafeiyu-memory-interchange/tests/panel-mapping.test.js',
  'local-dafeiyu-skill-lock/tests/host.test.js',
  'local-dafeiyu-skill-lock/tests/contract.test.js',
  'local-dafeiyu-skill-lock/tests/e2e.test.js',
])

try {
  const [mode = 'unit', selected] = process.argv.slice(2)
  if (!['unit', 'contract', 'all'].includes(mode)) throw new Error('Usage: node scripts/test.mjs unit|contract|all [plugin-name]')
  const plugins = (await readdir(root, { withFileTypes: true })).filter(e => e.isDirectory() && e.name.startsWith('local-')).map(e => e.name).sort()
  if (selected && !plugins.includes(selected)) throw new Error(`Unknown native plugin: ${selected}`)
  const files = []
  for (const plugin of selected ? [selected] : plugins) {
    const found = []
    for (const folder of ['test', 'tests']) {
      let entries
      try { entries = await readdir(join(root, plugin, folder)) }
      catch (error) { if (error.code === 'ENOENT') continue; throw error }
      for (const name of entries.sort()) {
        if (!/\.test\.m?js$/.test(name)) continue
        const relative = `${plugin}/${folder}/${name}`
        const source = await readFile(join(root, relative), 'utf8')
        if (/loadTestKit|createTestHost/.test(source) && !contracts.has(relative)) throw new Error(`Unclassified host test: ${relative}; add to contract suite before running.`)
        if (mode === 'all' || contracts.has(relative) === (mode === 'contract')) found.push(relative)
      }
    }
    if (!found.length) {
      console.log(`NO ${mode.toUpperCase()} TESTS: ${plugin}`)
      if (selected) throw new Error(`No ${mode} tests executed for ${plugin}; this is a coverage gap, not contract validation.`)
    }
    files.push(...found)
  }
  if (!selected && mode !== 'contract') files.push('tests/portability.test.mjs')
  if (mode !== 'unit') loadTestKit()
  if (files.length) {
    console.log(`Native ${mode} suite: ${files.length} files\n${files.join('\n')}`)
    const result = spawnSync(process.execPath, ['--test', ...files.map(f => resolve(root, f))], { stdio: 'inherit' })
    if (result.error) throw result.error
    process.exitCode = result.status ?? 1
  } else console.log(`No ${mode} tests executed; this is a coverage gap, not contract validation.`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
