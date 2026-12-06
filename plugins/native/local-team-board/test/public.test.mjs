import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../lib/index.js'

function createPlugin({ team, projectionError } = {}) {
  const registrations = { panels: new Map(), strips: new Map(), actions: new Map() }
  const snapshotCalls = []
  const session = { id: 'session-1' }
  const services = {
    sessions: {
      list: () => [session],
      get: (id) => id === session.id ? session : undefined,
    },
    sessionProjections: {
      snapshot: (observedSession, fields) => {
        snapshotCalls.push({ observedSession, fields })
        if (projectionError) throw projectionError
        return { values: { agentTeam: team } }
      },
      onChanged: () => () => {},
    },
  }
  const dshGo = {
    panel: (id, definition) => registrations.panels.set(id, definition),
    strip: (id, definition) => registrations.strips.set(id, definition),
    on: (id, handler) => registrations.actions.set(id, handler),
  }
  const ctx = {
    get: (name) => name === 'dshGo' ? dshGo : services[name],
    inject: (dependencies, register) => {
      assert.deepEqual(dependencies, ['dshGo'])
      register({ ...ctx, dshGo })
    },
    on: () => () => {},
  }

  apply(ctx)
  return { registrations, snapshotCalls, session }
}

function readPanelData(plugin, sessionId = 'session-1') {
  const emitted = []
  const stop = plugin.registrations.panels.get('team-board').data({ sessionId }, (data) => emitted.push(data))
  return { data: emitted.at(-1), stop }
}

function readStrip(plugin, sessionId = 'session-1') {
  const emitted = []
  const stop = plugin.registrations.strips.get('team-strip')({ sessionId }, (data) => emitted.push(data))
  return { data: emitted.at(-1), stop }
}

test('apply registers an empty panel when no team projection exists', () => {
  const plugin = createPlugin()
  const panel = plugin.registrations.panels.get('team-board')
  assert.equal(panel.view().title, '团队看板')

  const { data, stop } = readPanelData(plugin)
  assert.deepEqual(data, {
    memberCount: '0',
    total: '0',
    done: '0',
    blocked: '0',
    progressValue: 0,
    progressMax: 1,
    progressLabel: '暂无任务',
    progressCaption: '团队已就绪，缺的是可执行的共享任务',
    failureText: '',
    members: [{ title: '还没有团队', subtitle: '在对话里让 AI 组建团队', icon: 'team', tone: 'muted' }],
    tasks: [{
      title: '还没有共享任务',
      subtitle: '多步骤/多文件任务先拆任务再并行，点下面「让 AI 拆任务」',
      icon: 'tip',
      tone: 'muted',
    }],
  })
  stop()

  const strip = readStrip(plugin)
  assert.deepEqual(strip.data, { text: '团队未启用', icon: 'team' })
  strip.stop()
  assert.equal(plugin.snapshotCalls.length, 2)
  assert.deepEqual(plugin.snapshotCalls[0].fields, ['agentTeam'])
})

test('apply summarizes members, task states, blocked dependencies, and clipped labels', () => {
  const longSubject = '这是一个用于验证团队任务标题截断行为的超长任务标题，继续补充字符'.repeat(2)
  const plugin = createPlugin({ team: {
    members: [
      { name: '负责人', role: 'lead', phase: 'active' },
      { name: '审查员', role: 'teammate', phase: 'failed', error: '执行失败，需要检查环境和日志详情' },
    ],
    tasks: [
      { id: 'task-done', subject: '完成测试', status: 'completed', ownerName: '负责人' },
      { id: 'task-running', subject: '检查实现', status: 'in_progress', ownerName: '审查员' },
      { id: 'task-blocked', subject: longSubject, status: 'pending', ownerName: '审查员', blockedBy: ['task-running'], writeScopes: ['src/**'], ready: false },
      { id: 'task-pending', subject: '补充验证', status: 'pending', ready: true },
    ],
  } })

  const { data, stop } = readPanelData(plugin)
  assert.equal(data.memberCount, '2')
  assert.equal(data.total, '4')
  assert.equal(data.done, '1')
  assert.equal(data.blocked, '1')
  assert.equal(data.progressValue, 1)
  assert.equal(data.progressMax, 4)
  assert.equal(data.progressLabel, '完成 1/4')
  assert.equal(data.progressCaption, '2 待办 · 1 进行中 · 1 阻塞')
  assert.deepEqual(data.members[0], {
    title: '负责人', subtitle: '负责人', trailing: '运行中', icon: 'user', tone: 'good',
  })
  assert.equal(data.members[1].trailing, '失败')
  assert.equal(data.members[1].tone, 'bad')
  assert.equal(data.tasks[2].title, longSubject.slice(0, 39) + '…')
  assert.match(data.tasks[2].subtitle, /负责：审查员 · 待办 · 依赖 task-running · 写 src\/\*\* · 被阻塞/)
  assert.equal(data.tasks[2].trailing, '阻塞')
  assert.equal(data.tasks[2].icon, 'warning')
  assert.equal(data.tasks[2].tone, 'warn')
  stop()
})

test('strip reports completion tone and empty-task tone with its summary text', () => {
  const empty = createPlugin({ team: { members: [{ name: '主理人' }], tasks: [] } })
  const emptyStrip = readStrip(empty)
  assert.deepEqual(emptyStrip.data, { text: '团队1人 · 任务0/0', icon: 'team', tone: 'muted' })
  emptyStrip.stop()

  const complete = createPlugin({ team: {
    members: [{ name: '主理人' }, { name: '成员' }],
    tasks: [{ status: 'completed' }, { status: 'completed' }],
  } })
  const completeStrip = readStrip(complete)
  assert.deepEqual(completeStrip.data, { text: '团队2人 · 任务2/2', icon: 'team', tone: 'good' })
  completeStrip.stop()

  const active = createPlugin({ team: {
    members: [{ name: '主理人' }],
    tasks: [{ status: 'completed' }, { status: 'in_progress' }],
  } })
  const activeStrip = readStrip(active)
  assert.deepEqual(activeStrip.data, { text: '团队1人 · 任务1/2', icon: 'team', tone: 'info' })
  activeStrip.stop()
})

test('copy action renders markdown and split actions insert the task prompt', () => {
  const plugin = createPlugin({ team: {
    members: [{ name: '主理人', role: 'lead' }, { name: '成员', role: 'teammate' }],
    tasks: [{
      id: 'task-1', subject: '验证面板', status: 'pending', ownerName: '成员',
      blockedBy: ['task-0'], writeScopes: ['plugins/native/local-team-board/test/**'],
    }],
  } })
  const panel = plugin.registrations.panels.get('team-board')
  const copied = panel.actions.copy({ sessionId: 'session-1' })
  assert.deepEqual(copied, {
    copy: '# 团队任务板\n\n成员：主理人(负责人)、成员\n\n- [ ] task-1 验证面板 — @成员 — pending\n  - 依赖：task-0\n  - 写范围：plugins/native/local-team-board/test/**',
    toast: '任务清单已复制',
  })

  const split = panel.actions.split()
  assert.equal(split.insert, plugin.registrations.actions.get('split-team')().insert)
  assert.match(split.insert, /team_task_create/)
  assert.match(split.insert, /spawn_teammate/)
  assert.match(split.insert, /team_task_update complete/)
  assert.match(split.insert, /如果任务确实很小/)
})

test('projection failure falls back to empty panel and inactive strip data', () => {
  const plugin = createPlugin({ projectionError: new Error('projection unavailable') })
  const { data, stop } = readPanelData(plugin)
  assert.equal(data.memberCount, '0')
  assert.equal(data.total, '0')
  assert.equal(data.failureText, '')
  stop()

  const strip = readStrip(plugin)
  assert.deepEqual(strip.data, { text: '团队未启用', icon: 'team' })
  strip.stop()
})
