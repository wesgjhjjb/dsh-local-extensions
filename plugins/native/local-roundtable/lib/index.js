import { loadConfig, saveConfig, loadState, saveState, oneClickPreset, maskKey, newId, DATA_DIR } from './config.js'
import { buildRoundView, buildBoardView, messageNode, apiCard } from './view.js'
import { makeCaller } from './model.js'
import { runRound } from './round.js'
import { listModels, recommendAssignments, applyAssignments, recommendNodes } from './models.js'

export const name = 'local-roundtable'

const MAX_KEEP = 6

function fieldMap(value) {
  const out = {}
  const walk = (v, path) => {
    if (v === null || v === undefined) return
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      const key = String(path).split(/[.\[\]]/).filter(Boolean).pop() ?? ''
      if (key && !(key in out)) out[key] = String(v)
      return
    }
    if (Array.isArray(v)) { for (const item of v) walk(item, path); return }
    if (typeof v === 'object') { for (const [k, val] of Object.entries(v)) walk(val, k) }
  }
  walk(value, '')
  return out
}

export function apply(ctx) {
  ctx.inject(['dshGo', 'llm'], (ctx) => {
    const cfg = loadConfig()
    const sessions = new Map()
    const feeds = new Set()
    const modelsByApi = new Map()
    let controller = null
    let running = false

    const save = () => { try { saveConfig(cfg) } catch {} }
    const smartPreset = () => {
      const models = {}
      for (const api of cfg.apis) models[api.id] = modelsByApi.get(api.id) ?? (api.model ? [api.model] : [])
      const list = recommendAssignments(cfg, models)
      if (list.length > 0) applyAssignments(cfg, list)
      else oneClickPreset(cfg)
      cfg.recommendNodes = list.length > 0 ? recommendNodes(list) : []
      save()
      notify()
    }
    const persistState = () => {
      const snapshot = {}
      for (const [sid, st] of sessions) snapshot[sid] = st
      try { saveState(snapshot) } catch {}
    }

    function sess(sid) {
      const key = sid || 'shared'
      if (!sessions.has(key)) {
        const saved = loadState()[key]
        sessions.set(key, {
          requirement: saved?.requirement ?? '',
          draft: '',
          stage: 'idle',
          messages: [],
          summary: saved?.summary ?? '',
          summaryName: '',
          hint: '',
          error: '',
          ms: 0,
          history: [],
          at: saved?.at ?? 0,
        })
      }
      return sessions.get(key)
    }

    const assigned = (apiId) => cfg.roles.filter((r) => r.apiId === apiId).map((r) => r.name)
    const apiOf = (apiId) => cfg.apis.find((a) => a.id === apiId)

    function chatNodes(st) {
      const nodes = st.messages.slice(-MAX_KEEP).map((m) => messageNode({
        ...m,
        pending: st.stage === 'running' && !m.text && !m.error,
      }))
      if (nodes.length === 0) {
        nodes.push({ type: 'emptyState', title: '还没有发言', message: '写上这次要做什么，点开圆桌' })
      }
      if (st.stage === 'running') {
        nodes.push({ type: 'text', text: st.hint || '圆桌进行中…', tone: 'muted' })
      }
      return nodes
    }

    function roundData(sid) {
      const st = sess(sid)
      const assignedCount = cfg.roles.filter((r) => r.apiId).length
      return {
        stageText: st.stage === 'running' ? '进行中' : st.stage === 'done' ? '已完成' : st.stage === 'error' ? '出错' : '空闲',
        seatText: assignedCount + ' / ' + cfg.apis.filter((a) => a.enabled).length,
        hint: st.error
          ? '出错了：' + st.error
          : st.hint || (assignedCount === 0 ? '还没配岗位：点下面「一键标准项目组」' : '多模型并行发言，主持人汇总成方案。'),
        hintTone: st.error ? 'bad' : 'muted',
        chatNodes: chatNodes(st),
        summaryText: st.summary || '还没有方案。',
      }
    }

    function boardData() {
      const apiCards = cfg.apis.map((api) => apiCard({ ...api, keyMask: maskKey(api.apiKey) }, assigned(api.id)))
      return {
        pickRole: '', pickApi: '', probeApi: '', delApi: '', delRole: '',
        roleOptions: cfg.roles.map((r) => ({ label: r.name + (r.apiId ? ' ✓' : ''), value: r.id })),
        apiOptions: cfg.apis.map((a) => ({ label: a.label + ' · ' + a.model, value: a.id })),
        apiCards,
        recommendNodes: (cfg.recommendNodes && cfg.recommendNodes.length > 0) ? cfg.recommendNodes : [{
          type: 'emptyState', title: '还没做推荐', message: '先检测模型，再点「自动推荐岗位」',
        }],
        boardHint: '配置存在手机本地：' + DATA_DIR + '/config.json（API Key 只在这个文件里）',
      }
    }

    function notify(sid) {
      for (const feed of feeds) {
        try {
          if (feed.kind === 'round') feed.emit(roundData(feed.sid))
          else feed.emit(boardData())
        } catch {}
      }
    }

    function handleEvent(sid, event) {
      const st = sess(sid)
      if (event.t === 'member-start') {
        st.stage = 'running'
        st.messages.push({ memberId: event.memberId, name: roleName(event.memberId), model: modelOfRole(event.memberId), text: '' })
        st.hint = '正在发言：' + roleName(event.memberId)
      } else if (event.t === 'member-delta') {
        const msg = st.messages.find((m) => m.memberId === event.memberId)
        if (msg) msg.text = event.text
      } else if (event.t === 'member-done') {
        const msg = st.messages.find((m) => m.memberId === event.memberId)
        if (msg) { msg.text = event.text; msg.ms = event.ms }
      } else if (event.t === 'member-error') {
        const msg = st.messages.find((m) => m.memberId === event.memberId)
        if (msg) { msg.error = event.message; msg.text = '' }
      } else if (event.t === 'summary-start') {
        st.hint = '主持人正在汇总…'
      } else if (event.t === 'summary-delta') {
        st.summary = event.text
      } else if (event.t === 'summary') {
        st.summary = event.text
      } else if (event.t === 'summary-error') {
        st.error = '汇总失败：' + event.message
      }
      notify(sid)
    }

    const roleName = (roleId) => cfg.roles.find((r) => r.id === roleId)?.name ?? '成员'
    const modelOfRole = (roleId) => {
      const role = cfg.roles.find((r) => r.id === roleId)
      return role ? (apiOf(role.apiId)?.model ?? '') : ''
    }

    function startRun(sid, requirement) {
      if (running) return '上一场还没跑完'
      const st = sess(sid)
      running = true
      controller = new AbortController()
      st.stage = 'running'
      st.messages = []
      st.summary = ''
      st.error = ''
      st.hint = '准备开场…'
      st.requirement = requirement
      notify(sid)
      const history = st.history.slice(-4)
      runRound({
        roles: cfg.roles,
        apiOf,
        requirement,
        history,
        callModel: makeCaller(ctx),
        onEvent: (event) => handleEvent(sid, event),
        signal: controller.signal,
      }).then((result) => {
        st.stage = 'done'
        st.summary = result.summary || st.summary
        st.summaryName = result.summaryName
        st.ms = result.ms
        st.at = Date.now()
        st.history.push({ role: 'user', content: requirement })
        if (result.summary) st.history.push({ role: 'assistant', content: result.summary })
        st.history = st.history.slice(-8)
        st.requirement = ''
      }).catch((error) => {
        st.stage = 'error'
        st.error = String(error?.message ?? error).slice(0, 180)
      }).finally(() => {
        running = false
        controller = null
        notify(sid)
        persistState()
      })
      return ''
    }

    function effectOf(build) { return build }

    ctx.dshGo.panel('roundtable', {
      view: () => buildRoundView(),
      data: (scope, emit) => {
        const entry = { kind: 'round', sid: scope.sessionId ?? 'shared', emit }
        feeds.add(entry)
        emit(roundData(entry.sid))
        return () => feeds.delete(entry)
      },
      actions: {
        run: (scope, event) => {
          const fields = fieldMap(event?.value)
          const requirement = String(fields.draft ?? fields.requirement ?? '').trim()
          if (!requirement) return { toast: '先写这次要做什么' }
          const problem = startRun(scope.sessionId, requirement.slice(0, 2000))
          if (problem) return { toast: problem }
          return { toast: '圆桌开始了' }
        },
        preset: () => {
          smartPreset()
          return { refresh: true, toast: '已按模型能力配齐 12 个岗位' }
        },
        adopt: (scope) => {
          const st = sess(scope.sessionId)
          if (!st.summary) return { toast: '还没有方案' }
          const text = ('按圆桌方案执行：\n' + st.summary + '\n\n按上面的分工表开始落地，先给第一版结果。').slice(0, 1990)
          return { insert: text, toast: '已放进输入框' }
        },
        clear: (scope) => {
          const st = sess(scope.sessionId)
          st.stage = 'idle'; st.messages = []; st.summary = ''; st.error = ''; st.hint = ''; st.requirement = ''
          notify(scope.sessionId)
          return { toast: '已清空' }
        },
        stop: () => {
          if (!running || !controller) return { toast: '现在没有在跑' }
          try { controller.abort() } catch {}
          return { toast: '已请求停止' }
        },
        goto: (scope, event) => {
          const panel = event?.value?.panel
          return { open: 'panel:' + (panel === 'board' ? 'board' : 'roundtable') }
        },
      },
    })

    ctx.dshGo.panel('board', {
      view: () => buildBoardView(cfg),
      data: (scope, emit) => {
        const entry = { kind: 'board', emit }
        feeds.add(entry)
        emit(boardData())
        return () => feeds.delete(entry)
      },
      actions: {
        assign: (scope, event) => {
          const fields = fieldMap(event?.value)
          const roleId = fields.pickRole
          const apiId = fields.pickApi
          if (!roleId) return { toast: '先选一个岗位' }
          if (!apiId) return { toast: '先选一个 API 窗口' }
          const role = cfg.roles.find((r) => r.id === roleId)
          const api = apiOf(apiId)
          if (!role || !api) return { toast: '没找到这个岗位或窗口' }
          role.apiId = apiId
          cfg.recommendNodes = []
          save()
          notify()
          return { refresh: true, toast: role.name + ' 已挂到 ' + api.label }
        },
        unassign: () => {
          for (const role of cfg.roles) role.apiId = null
          cfg.recommendNodes = []
          save(); notify()
          return { toast: '已清空所有分配' }
        },
        preset: () => {
          smartPreset()
          return { refresh: true, toast: '已按模型能力配齐 12 个岗位' }
        },
        add: (scope, event) => {
          const f = fieldMap(event?.value)
          const label = String(f.newLabel ?? '').trim()
          const model = String(f.newModel ?? '').trim()
          const base = String(f.newBase ?? '').trim()
          const key = String(f.newKey ?? '').trim()
          if (!label || !model || !base) return { toast: '名称、模型、Base URL 都要填' }
          cfg.apis.push({
            id: newId('api'), label: label.slice(0, 20), model: model.slice(0, 80),
            source: 'custom', provider: '', baseURL: base.slice(0, 200), apiKey: key.slice(0, 200),
            api: f.newApi === 'responses' ? 'responses' : 'chat', enabled: true, models: [],
          })
          save(); notify()
          return { toast: '已添加 ' + label }
        },
        addRole: (scope, event) => {
          const f = fieldMap(event?.value)
          const name = String(f.roleName ?? '').trim()
          if (!name) return { toast: '先写岗位名' }
          cfg.roles.push({ id: newId('role'), name: name.slice(0, 12), hint: String(f.roleHint ?? '').slice(0, 80), apiId: null })
          save(); notify()
          return { toast: '已添加岗位 ' + name }
        },
        delApi: (scope, event) => {
          const id = fieldMap(event?.value).delApi
          const api = apiOf(id)
          if (!api) return { toast: '先选要删的窗口' }
          cfg.apis = cfg.apis.filter((a) => a.id !== id)
          for (const role of cfg.roles) if (role.apiId === id) role.apiId = null
          save(); notify()
          return { toast: '已删除 ' + api.label }
        },
        delRole: (scope, event) => {
          const id = fieldMap(event?.value).delRole
          const role = cfg.roles.find((r) => r.id === id)
          if (!role) return { toast: '先选要删的岗位' }
          cfg.roles = cfg.roles.filter((r) => r.id !== id)
          save(); notify()
          return { toast: '已删除岗位 ' + role.name }
        },
        probe: (scope, event) => {
          const id = fieldMap(event?.value).probeApi ?? fieldMap(event?.value).pickApi
          const api = apiOf(id)
          if (!api) return { toast: '先选一个 API 窗口' }
          listModels(api, ctx).then((models) => {
            modelsByApi.set(api.id, models)
            api.models = models
            save()
            const head = models.slice(0, 6).map((m) => api.label + ' · ' + m)
            cfg.recommendNodes = [{
              type: 'callout',
              tone: 'good',
              text: api.label + ' 里有 ' + models.length + ' 个模型：' + head.join('、') + (models.length > 6 ? ' 等' : ''),
            }]
            notify()
          }).catch((error) => {
            cfg.recommendNodes = [{ type: 'callout', tone: 'bad', text: '检测失败：' + String(error?.message ?? error).slice(0, 120) }]
            notify()
          })
          return { toast: '正在检测 ' + api.label + ' 的模型…' }
        },
        recommend: () => {
          for (const api of cfg.apis) {
            if (!modelsByApi.has(api.id) && api.model) modelsByApi.set(api.id, [api.model])
          }
          const assignments = recommendAssignments(cfg, Object.fromEntries(modelsByApi))
          if (assignments.length === 0) return { toast: '先添加至少一个 API 窗口' }
          applyAssignments(cfg, assignments)
          cfg.recommendNodes = recommendNodes(assignments)
          save(); notify()
          return { toast: '已按模型能力推荐并分配岗位' }
        },
        goto: (scope, event) => {
          const panel = event?.value?.panel
          return { open: 'panel:' + (panel === 'roundtable' ? 'roundtable' : 'board') }
        },
      },
    })

    ctx.dshGo.on('open-round', () => ({ open: 'panel:roundtable' }))
  })
}