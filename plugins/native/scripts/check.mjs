import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { kitFile } from './kit.cjs'

try {
  const [directory = '.', ...args] = process.argv.slice(2)
  const result = spawnSync(process.execPath, [kitFile('bin/check.mjs'), resolve(directory), ...args], { stdio: 'inherit' })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
