const { homedir } = require('node:os')
const { resolve, join, isAbsolute } = require('node:path')
const { statSync } = require('node:fs')

function kitFile(relative, env = process.env, home = homedir()) {
  const explicit = env.DSH_GO_PLUGIN_KIT?.trim()
  const root = explicit || join(env.DSH_HOME?.trim() || join(home, '.dsh'), 'skills', 'dsh-go-plugin', 'kit')
  if (!isAbsolute(root)) throw new Error('DSH_GO_PLUGIN_KIT and DSH_HOME must be absolute paths.')
  const file = resolve(root, relative)
  try {
    if (statSync(file).isFile()) return file
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error
  }
  throw new Error(`Missing dsh-go-plugin kit dependency: ${file}\nObtain a trusted, compatible dsh-go-plugin kit separately (not bundled in this repository).\nSet DSH_GO_PLUGIN_KIT=/absolute/path/to/kit, or install it at $DSH_HOME/skills/dsh-go-plugin/kit.\nExpected lib/testing.js for contract tests and bin/check.mjs for checker. Run npm test for kit-independent tests.`)
}

function loadTestKit() {
  const kit = require(kitFile('lib/testing.js'))
  if (typeof kit.createTestHost !== 'function') throw new Error('Incompatible dsh-go-plugin kit: lib/testing.js must export createTestHost.')
  return kit
}

module.exports = { kitFile, loadTestKit }
