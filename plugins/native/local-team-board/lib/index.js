// dsh-go 原生插件：把本会话的 agentTeam 投影画成团队看板。
// 只读投影；操作按钮只往输入框写提示词，不直接派活。
export const name = 'local-team-board'

// 插件实例的根上下文；服务在面板打开时才解析，避免加载顺序影响。
let rootCtx = null

function service(name) {
  try {
    return rootCtx?.get?.(name) ?? undefined
  } catch {
    return undefined
  }
}

const SPLIT_PROMPT = `这件事请用 Agent Teams 分担，不要全部自己串行做：
1. 先 team_task_list 看现有任务，把剩余工作拆成 2–4 个可验收的共享任务（team_task_create）：每个写清 subject、description、write scope、blocked_by 依赖。
2. 用 spawn_teammate 把相互独立或能并行的任务派给 teammate；prompt 里写明任务 id、交付物、验收标准。你自己保留关键路径与最终整合。
3. 收尾：team_task_list 核对所有任务，跑验证，逐条 team_task_update complete，最后向用户汇总「谁完成了什么、验证结果」。
如果任务确实很小（单文件、一步完成），直接说明为什么不需要拆。`

const PHASE = {
  provisioning: { text: '启动中', tone: 'pending', icon: 'clock' },
  active: { text: '运行中', tone: 'good', icon: 'user' },
  failed: { text: '失败', tone: 'bad', icon: 'warning' },
}

const STATUS = {
  pending: { text: '待办', tone: 'pending', icon: 'todo' },
  in_progress: { text: '进行中', tone: 'info', icon: 'running' },
  completed: { text: '已完成', tone: 'good', icon: 'done' },
}

function clip(text, max) {
  const value = String(text ?? '').trim()
  return value.length <= max ? value : value.slice(0, max - 1) + '…'
}

function taskBlocked(task) {
  return task.status === 'pending' && task.ready === false
}

function readTeam(sessionId) {
  try {
    let id = sessionId
    if (!id) {
      const list = service('sessions')?.list?.() ?? []
      id = Array.isArray(list) && list.length > 0 ? list[list.length - 1]?.id : undefined
    }
    const session = id ? service('sessions')?.get?.(id) : undefined
    if (!session) return undefined
    return service('sessionProjections')?.snapshot?.(session, ['agentTeam'])?.values?.agentTeam
  } catch {
    return undefined
  }
}

function teamToData(sessionId) {
  const team = readTeam(sessionId)
  const members = Array.isArray(team?.members) ? team.members : []
  const tasks = Array.isArray(team?.tasks) ? team.tasks : []
  const total = tasks.length
  const done = tasks.filter((task) => task.status === 'completed').length
  const blocked = tasks.filter(taskBlocked).length
  const running = tasks.filter((task) => task.status === 'in_progress').length
  const pending = tasks.filter((task) => task.status === 'pending').length
  const failureText = typeof team?.failure === 'string' && team.failure !== '' ? '投影异常：' + clip(team.failure, 80) : ''

  const memberRows = members.map((member) => {
    const phase = PHASE[member.phase] ?? PHASE.provisioning
    return {
      title: member.name,
      subtitle: (member.role === 'lead' ? '负责人' : '成员') + (member.error ? ' · ' + clip(member.error, 30) : ''),
      trailing: phase.text,
      icon: phase.icon,
      tone: phase.tone,
    }
  })
  if (memberRows.length === 0) {
    memberRows.push({ title: '还没有团队', subtitle: '在对话里让 AI 组建团队', icon: 'team', tone: 'muted' })
  }

  const taskRows = tasks.map((task) => {
    const status = STATUS[task.status] ?? STATUS.pending
    const meta = [task.ownerName ? '负责：' + task.ownerName : '未认领', status.text]
    if (Array.isArray(task.blockedBy) && task.blockedBy.length > 0) meta.push('依赖 ' + task.blockedBy.join('、'))
    if (Array.isArray(task.writeScopes) && task.writeScopes.length > 0) meta.push('写 ' + task.writeScopes.join('、'))
    if (taskBlocked(task)) meta.push('被阻塞')
    return {
      title: clip(task.subject, 40),
      subtitle: clip(meta.join(' · '), 60),
      trailing: taskBlocked(task) ? '阻塞' : status.text,
      icon: taskBlocked(task) ? 'warning' : status.icon,
      tone: taskBlocked(task) ? 'warn' : status.tone,
    }
  })
  if (taskRows.length === 0) {
    taskRows.push({
      title: '还没有共享任务',
      subtitle: '多步骤/多文件任务先拆任务再并行，点下面「让 AI 拆任务」',
      icon: 'tip',
      tone: 'muted',
    })
  }

  return {
    memberCount: String(members.length),
    total: String(total),
    done: String(done),
    blocked: String(blocked),
    progressValue: done,
    progressMax: total === 0 ? 1 : total,
    progressLabel: total === 0 ? '暂无任务' : '完成 ' + done + '/' + total,
    progressCaption: total === 0
      ? '团队已就绪，缺的是可执行的共享任务'
      : pending + ' 待办 · ' + running + ' 进行中 · ' + blocked + ' 阻塞',
    failureText,
    members: memberRows,
    tasks: taskRows,
  }
}

function stripText(sessionId) {
  const team = readTeam(sessionId)
  if (!team) return { text: '团队未启用', icon: 'team' }
  const members = Array.isArray(team.members) ? team.members.length : 0
  const tasks = Array.isArray(team.tasks) ? team.tasks : []
  const done = tasks.filter((task) => task.status === 'completed').length
  return {
    text: clip('团队' + members + '人 · 任务' + done + '/' + tasks.length, 24),
    icon: 'team',
    tone: tasks.length === 0 ? 'muted' : done === tasks.length ? 'good' : 'info',
  }
}

function markdown(sessionId) {
  const team = readTeam(sessionId)
  if (!team) return '团队未启用'
  const members = Array.isArray(team.members) ? team.members : []
  const tasks = Array.isArray(team.tasks) ? team.tasks : []
  const lines = ['# 团队任务板', '', '成员：' + members.map((m) => (m.role === 'lead' ? m.name + '(负责人)' : m.name)).join('、')]
  if (tasks.length === 0) lines.push('', '暂无共享任务。')
  else {
    lines.push('')
    for (const task of tasks) {
      const box = task.status === 'completed' ? '[x]' : '[ ]'
      const owner = task.ownerName ? '@' + task.ownerName : '(未认领)'
      lines.push('- ' + box + ' ' + task.id + ' ' + task.subject + ' — ' + owner + ' — ' + task.status)
      if (Array.isArray(task.blockedBy) && task.blockedBy.length > 0) lines.push('  - 依赖：' + task.blockedBy.join('、'))
      if (Array.isArray(task.writeScopes) && task.writeScopes.length > 0) lines.push('  - 写范围：' + task.writeScopes.join('、'))
    }
  }
  return lines.join('\n').slice(0, 8000)
}

export function apply(ctx) {
  rootCtx = ctx
  ctx.inject(['dshGo'], (ctx) => {
    // 服务在每次读取时用 rootCtx.get 解析：checker 的测试宿主没有它们，取不到就当没有团队数据。

    const subscribe = (sessionId, emit) => {
      let timer
      const fire = () => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          try { emit(teamToData(sessionId)) } catch {}
        }, 150)
      }
      let off = () => {}
      try {
        const projections = ctx.get('sessionProjections')
        if (projections && typeof projections.onChanged === 'function') {
          off = projections.onChanged((session) => {
            if (!sessionId || !session || session.id === sessionId) fire()
          })
        } else if (typeof ctx.on === 'function') {
          off = ctx.on('session/event', (session) => {
            if (!sessionId || !session || session.id === sessionId) fire()
          })
        }
      } catch {}
      return () => { clearTimeout(timer); try { off() } catch {} }
    }

    ctx.dshGo.panel('team-board', {
      view: () => ({
        v: 1,
        type: 'stack',
        title: '团队看板',
        children: [
          { type: 'row', children: [
            { type: 'metric', label: '成员', value: { $: 'data.memberCount' } },
            { type: 'metric', label: '任务', value: { $: 'data.total' } },
            { type: 'metric', label: '完成', value: { $: 'data.done' }, tone: 'good' },
            { type: 'metric', label: '阻塞', value: { $: 'data.blocked' }, tone: 'warn' },
          ] },
          { type: 'progress', value: { $: 'data.progressValue' }, max: { $: 'data.progressMax' }, label: { $: 'data.progressLabel' }, caption: { $: 'data.progressCaption' } },
          { type: 'text', text: { $: 'data.failureText' }, tone: 'bad' },
          { type: 'text', text: '成员', style: { size: 'title', weight: 'bold' } },
          { type: 'list', items: { $: 'data.members' } },
          { type: 'text', text: '任务', style: { size: 'title', weight: 'bold' } },
          { type: 'list', items: { $: 'data.tasks' } },
          { type: 'actions', items: [
            { label: '让 AI 拆任务', action: 'split', icon: 'team', style: 'primary' },
            { label: '复制清单', action: 'copy', icon: 'copy' },
            { label: '刷新', action: 'refresh', icon: 'refresh' },
          ] },
        ],
      }),
      data: (scope, emit) => {
        const sessionId = scope?.sessionId
        try { emit(teamToData(sessionId)) } catch {}
        return subscribe(sessionId, emit)
      },
      actions: {
        split: () => ({ insert: SPLIT_PROMPT }),
        copy: (scope) => ({ copy: markdown(scope?.sessionId), toast: '任务清单已复制' }),
        refresh: () => ({ refresh: true }),
      },
    })

    ctx.dshGo.strip('team-strip', (scope, emit) => {
      const sessionId = scope?.sessionId
      const tick = () => { try { emit(stripText(sessionId)) } catch {} }
      tick()
      return subscribe(sessionId, () => tick())
    })

    ctx.dshGo.on('split-team', () => ({ insert: SPLIT_PROMPT }))
  })
}