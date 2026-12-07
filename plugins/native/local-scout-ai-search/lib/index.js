export const providers = Object.freeze([
  { id: 'web', label: 'Web', url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  { id: 'news', label: 'News', url: (q) => `https://news.google.com/search?q=${encodeURIComponent(q)}` },
  { id: 'academic', label: 'Academic', url: (q) => `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}` },
  { id: 'video', label: 'Video', url: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` },
])

export function buildSources(query) {
  const q = String(query || '').trim()
  if (!q) return []
  return providers.map((provider, index) => ({
    id: provider.id,
    title: `${provider.label}: ${q}`,
    url: provider.url(q),
    provider: provider.label,
    saved: false,
    rank: index + 1,
  }))
}

export function toggleSaved(sources, id) {
  return sources.map((source) => source.id === id ? { ...source, saved: !source.saved } : source)
}

export function makeNotesExport(query, notes, sources) {
  const saved = sources.filter((source) => source.saved)
  return ['Scout 研究笔记', '', `问题：${query || ''}`, '', `笔记：${notes || ''}`, '', '收藏来源：', ...saved.map((source) => `- ${source.title} ${source.url}`)].join('\n')
}

const sessionState = new Map()
function stateFor(scope) {
  const key = scope?.sessionId || 'default'
  if (!sessionState.has(key)) sessionState.set(key, { query: '', provider: 'web', notes: '', sources: [], status: '输入问题后开始搜索。' })
  return sessionState.get(key)
}
function hasSurface(caps, surface) {
  return Array.isArray(caps?.surfaces) && caps.surfaces.includes(surface)
}

function viewFor(caps) {
  const placement = hasSurface(caps, 'session.tab') ? 'session.tab' : 'features'
  return { v: 2, type: 'stack', title: 'Scout 研究', children: [
    { type: 'text', text: '四类来源仅打开原始搜索页；插件不会抓取或生成搜索结果。', tone: 'muted' },
    { type: 'textField', label: '研究问题', bind: 'data.query', placeholder: '输入关键词或问题' },
    { type: 'segmented', label: '来源', bind: 'data.provider', options: providers.map((p) => ({ label: p.label, value: p.id })), value: 'web' },
    { type: 'actions', items: [{ label: '开始搜索', action: 'search', icon: 'search', style: 'primary' }] },
    { type: 'text', text: { $: 'data.status' }, tone: 'muted' },
    { type: 'list', items: { $: 'data.sources' } },
    { type: 'textField', label: '研究笔记', bind: 'data.notes', placeholder: '会话内保存，重启或换会话后清空', multiline: true },
    { type: 'actions', items: [
      { label: '复制笔记', action: 'copy', icon: 'copy', style: 'plain' },
      { label: '打开收藏', action: 'openSaved', icon: 'external', style: 'plain' },
    ] },
    { type: 'text', text: `面板位置：${placement}`, tone: 'muted' },
  ] }
}

export const name = 'local-scout-ai-search'
export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.on('open', (scope) => ({ open: 'panel:search' }))
    ctx.dshGo.panel('search', {
      view: (scope, caps) => viewFor(caps),
      data: (scope, emit) => {
        const state = stateFor(scope)
        const publish = () => emit({ ...state, sources: state.sources.map((source) => ({ title: source.title, subtitle: source.provider, trailing: source.saved ? '已收藏' : '收藏', icon: source.saved ? 'favorite' : 'bookmark', action: { id: 'toggle', args: { id: source.id } } })) })
        publish()
        return () => {}
      },
      actions: {
        search: (scope, event) => {
          const state = stateFor(scope)
          const query = String(event?.value?.query || '').trim()
          const provider = String(event?.value?.provider || 'web')
          if (!query) return { toast: '请先输入研究问题' }
          state.query = query
          state.provider = provider
          state.sources = buildSources(query).filter((source) => source.id === provider || provider === 'web')
          state.status = '已准备原始搜索链接，请选择来源打开。'
          return { patch: { ...state }, toast: '已生成搜索链接' }
        },
        toggle: (scope, event) => {
          const state = stateFor(scope)
          state.sources = toggleSaved(state.sources, event?.value?.id)
          return { patch: { sources: state.sources }, toast: state.sources.some((source) => source.id === event?.value?.id && source.saved) ? '已收藏来源' : '已取消收藏' }
        },
        copy: (scope) => {
          const state = stateFor(scope)
          return { copy: makeNotesExport(state.query, state.notes, state.sources), toast: '研究笔记已复制' }
        },
        source: (scope, event) => {
          const state = stateFor(scope)
          const source = state.sources.find((item) => item.id === event?.value?.id)
          return source ? { link: source.url } : { toast: '来源链接暂时不可用' }
        },
        openSaved: (scope) => {
          const source = stateFor(scope).sources.find((item) => item.saved)
          return source ? { link: source.url } : { toast: '还没有收藏来源' }
        },
      },
    })
  })
}
