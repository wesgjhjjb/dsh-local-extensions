const MAX_SPEAKERS = 3

const SPEAK_ORDER = ['product', 'arch', 'qa', 'backend', 'frontend', 'data', 'design', 'pm', 'ops', 'security', 'docs', 'custom']

const clean = (text) =>
  String(text ?? '')
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

function pickSpeakers(roles) {
  const assigned = roles.filter((r) => r.apiId)
  const chair = assigned.find((r) => r.id === 'chair') ?? assigned.find((r) => /主持|评审|汇总/.test(r.name))
  const pool = assigned.filter((r) => r !== chair)
  const ranked = [...pool].sort((a, b) => {
    const ai = SPEAK_ORDER.indexOf(a.id); const bi = SPEAK_ORDER.indexOf(b.id)
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
  })
  return { speakers: ranked.slice(0, MAX_SPEAKERS), chair: chair ?? ranked[0] ?? assigned[0] }
}

function historyText(history) {
  const rows = (history ?? []).slice(-6).filter((m) => m && m.content)
  if (rows.length === 0) return ''
  return '【前几轮已经聊过】\n' + rows.map((m) => (m.role === 'assistant' ? '圆桌：' : '用户：') + clean(m.content).slice(0, 800)).join('\n') + '\n\n'
}

function speakerSystem(role) {
  return [
    '你是圆桌会议上的「' + role.name + '」。',
    '你的岗位职责：' + (role.hint || '从你的专业角度给出意见') + '。',
    '规则：只输出你自己的发言；中文；400 字以内；具体、可执行；不要复述需求，不要客套，不要写"作为…"这类开头。',
  ].join('')
}

function chairSystem(role) {
  return [
    '你是圆桌会议的主持人（' + role.name + '）。',
    '把所有人的发言综合成一份可以直接开工的方案。',
    '格式（纯文本，不用 Markdown 表格）：\n【结论】一句话\n【分工表】每行：岗位 → 任务 → 产出\n【关键风险】最多 3 条\n【下一步】最多 3 条',
    '中文，1200 字以内，不客套，不重复发言原文。',
  ].join('')
}

/**
 * 跑一场圆桌：发言席并行发言 → 主持人汇总。
 * callModel(api, { system, messages, maxTokens, temperature, onDelta, signal }) -> { text, ms }
 */
export async function runRound({ roles, apiOf, requirement, history = [], callModel, onEvent = () => {}, signal } = {}) {
  const started = Date.now()
  const demand = clean(requirement)
  if (!demand) throw new Error('先写上这次要做什么')
  const { speakers, chair } = pickSpeakers(roles ?? [])
  if (speakers.length === 0) throw new Error('还没有把岗位挂到 API 窗口上，先去席位配置点一下"一键配置"')
  const historyBlock = historyText(history)
  const messages = []
  const emit = (event) => { try { onEvent(event) } catch {} }

  await Promise.all(speakers.map(async (role) => {
    const api = apiOf(role.apiId)
    const entry = { memberId: role.id, name: role.name, model: api?.model ?? '', text: '', ms: 0 }
    messages.push(entry)
    if (!api || !api.enabled) {
      entry.error = '这个岗位挂的 API 没启用'
      emit({ t: 'member-error', memberId: role.id, message: entry.error })
      return
    }
    emit({ t: 'member-start', memberId: role.id })
    try {
      const result = await callModel(api, {
        system: speakerSystem(role),
        messages: [{ role: 'user', content: historyBlock + '【本次需求】\n' + demand + '\n\n请从「' + role.name + '」的岗位视角给出你的意见。' }],
        maxTokens: 1600,
        temperature: 0.7,
        signal,
        onDelta: (delta) => { entry.text += delta; emit({ t: 'member-delta', memberId: role.id, text: entry.text }) },
      })
      entry.text = clean(result.text).slice(0, 4000)
      entry.ms = result.ms
      emit({ t: 'member-done', memberId: role.id, text: entry.text, ms: entry.ms })
    } catch (error) {
      entry.error = String(error?.message ?? error).slice(0, 180)
      emit({ t: 'member-error', memberId: role.id, message: entry.error })
    }
  }))

  let summary = ''
  const moderator = chair ?? speakers[0]
  const moderatorApi = moderator ? apiOf(moderator.apiId) : undefined
  if (moderator && moderatorApi && moderatorApi.enabled) {
    const blocks = messages
      .filter((m) => m.text)
      .map((m) => '【' + m.name + '】\n' + m.text.slice(0, 1200))
      .join('\n\n')
    emit({ t: 'summary-start', memberId: moderator.id })
    try {
      const result = await callModel(moderatorApi, {
        system: chairSystem(moderator),
        messages: [{ role: 'user', content: historyBlock + '【本次需求】\n' + demand + '\n\n' + blocks + '\n\n请给出最终方案。' }],
        maxTokens: 2400,
        temperature: 0.5,
        signal,
        onDelta: (delta) => { summary += delta; emit({ t: 'summary-delta', text: summary }) },
      })
      summary = clean(result.text).slice(0, 12000) || clean(summary).slice(0, 12000)
    } catch (error) {
      emit({ t: 'summary-error', message: String(error?.message ?? error).slice(0, 180) })
    }
  }
  emit({ t: 'summary', text: summary })
  return {
    roundId: 'r-' + Date.now().toString(36),
    requirement: demand,
    messages: messages.map((m) => ({ ...m, text: clean(m.text).slice(0, 4000) })),
    summary,
    summaryName: moderator?.name ?? '',
    ms: Date.now() - started,
  }
}
