// 假宿主行为测试：不启动 App，验证 data/actions/strip 的实际输出。
// 运行：node test/behavior.test.mjs
import { loadTestKit } from '../../scripts/kit.cjs'
const { createTestHost } = loadTestKit()
import * as plugin from '../lib/index.js'

const members = [
  { id: 'lead-1', name: 'lead', role: 'lead', phase: 'active' },
  { id: 'm-1', name: 'auditor', role: 'teammate', phase: 'active' },
]
const tasks = [
  { id: 'task-1', revision: 1, subject: '审计页面', description: '', status: 'in_progress', ownerName: 'auditor', blockedBy: [], writeScopes: ['team-console'], ready: true, writeScopeWarnings: [] },
  { id: 'task-2', revision: 1, subject: '写规则', description: '', status: 'pending', blockedBy: ['task-1'], writeScopes: [], ready: false, writeScopeWarnings: [] },
  { id: 'task-3', revision: 2, subject: '验证', description: '', status: 'completed', blockedBy: [], writeScopes: [], ready: true, writeScopeWarnings: [] },
]
const sessions = { list: () => [{ id: 's1' }], get: (id) => (id === 's1' ? { id: 's1' } : undefined) }
const sessionProjections = {
  snapshot: () => ({ values: { agentTeam: { members, tasks } } }),
  onChanged: () => () => {},
}
const host = createTestHost({ dir: new URL('..', import.meta.url).pathname, services: { sessions, sessionProjections }, caps: { features: [] } })
plugin.apply(host.ctx)

const panel = await host.view('team-board', { sessionId: 's1' })
if (panel.view.type !== 'stack') throw new Error('panel view missing')
const strip = host.subscribe('team-strip', { sessionId: 's1' })
await strip.settled
const text = strip.data?.text ?? strip.history?.at(-1)?.text
if (text !== '团队2人 · 任务1/3') throw new Error('strip text: ' + text)
const split = await host.invoke('split-team', { context: {} })
const insert = JSON.stringify(split)
if (!insert.includes('team_task_create') || !insert.includes('spawn_teammate')) throw new Error('split prompt incomplete')
const copy = await host.invoke('team-board', { context: { sessionId: 's1' }, action: 'copy' })
if (!JSON.stringify(copy).includes('task-1')) throw new Error('copy markdown incomplete')
host.dispose()
console.log('PASS panel + strip + split + copy')
