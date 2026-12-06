// 模型能力画像 + 岗位适配推荐。
// 依据：官方模型定位、公开评测与社区口碑汇总（2026-11 整理）。可信度分级：
//   官方 = 厂商自己的定位说明；评测 = 第三方独立评测/榜单；社区 = 用户口碑。
// 每条画像都带来源链接，面板里会原样标注，用户可自行核对。
const SOURCES = {
  gptOfficial: { title: 'OpenAI：Introducing GPT-5', url: 'https://openai.com/index/introducing-gpt-5/', cred: '官方' },
  claudeCode: { title: 'CodeRabbit：Claude Sonnet 4.5 实测', url: 'https://www.coderabbit.ai/blog/claude-sonnet-45-better-performance-but-a-paradox', cred: '评测' },
  claudeCompare: { title: 'Cosmic JS：Sonnet 4.6 vs 4.5 对比', url: 'https://www.cosmicjs.com/blog/claude-sonnet-46-vs-sonnet-45-a-real-world-comparison', cred: '评测' },
  deepseekEval: { title: 'DeepInfra：DeepSeek / Qwen / GLM 对比', url: 'https://deepinfra.com/blog/deepseek-v4-flash-vs-qwen3-6-vs-glm-4-6', cred: '评测' },
  deepseekPaper: { title: 'arXiv：DeepSeek 技术报告', url: 'https://arxiv.org/html/2512.02556v1', cred: '评测' },
  cnModels: { title: 'DigitalApplied：国产模型（Qwen/GLM/Kimi）横评', url: 'https://www.digitalapplied.com/blog/chinese-ai-models-kimi-k2-qwen-3-coder-glm-4-5', cred: '评测' },
  local: { title: '社区讨论（LocalLLaMA）', url: 'https://www.reddit.com/r/LocalLLaMA/comments/1pbaf8x/deepseek_v32_speciale_it_has_good_benchmarks/', cred: '社区' },
}

export const FAMILIES = [
  {
    key: 'gpt',
    label: 'GPT 系',
    match: /gpt|openai|o[1-9](?![0-9])/i,
    strengths: ['规划拆解', '通用推理', '评审把关', '文档写作'],
    sources: [SOURCES.gptOfficial, SOURCES.local],
  },
  {
    key: 'claude',
    label: 'Claude 系',
    match: /claude|sonnet|opus|haiku/i,
    strengths: ['长文写作', '代码评审', '复杂重构', '需求梳理'],
    sources: [SOURCES.claudeCode, SOURCES.claudeCompare],
  },
  {
    key: 'deepseek',
    label: 'DeepSeek 系',
    match: /deepseek/i,
    strengths: ['数学推理', '算法实现', '代码生成', '低成本批量'],
    sources: [SOURCES.deepseekEval, SOURCES.deepseekPaper],
  },
  {
    key: 'glm',
    label: 'GLM 系',
    match: /glm|chatglm|zhipu/i,
    strengths: ['中文表达', '智能体任务', '性价比', '日常开发'],
    sources: [SOURCES.cnModels, SOURCES.local],
  },
  {
    key: 'qwen',
    label: 'Qwen 系',
    match: /qwen|qwen3|tongyi/i,
    strengths: ['中文与多语', '代码生成', '工具调用', '开源可控'],
    sources: [SOURCES.cnModels, SOURCES.deepseekEval],
  },
  {
    key: 'spark',
    label: '星火/通用',
    match: /spark|mimo|doubao|kimi|xinghuo/i,
    strengths: ['中文对话', '通用问答'],
    sources: [SOURCES.local],
  },
]

/** 岗位 → 优先模型家族（数字是契合度，越高越适合）。 */
export const ROLE_FIT = {
  product: { gpt: 5, claude: 4, glm: 3, qwen: 3, deepseek: 2, spark: 2 },
  pm: { gpt: 5, claude: 4, deepseek: 3, glm: 3, qwen: 3, spark: 2 },
  arch: { gpt: 5, claude: 5, deepseek: 4, glm: 3, qwen: 3, spark: 2 },
  design: { claude: 5, gpt: 4, qwen: 3, glm: 3, deepseek: 2, spark: 2 },
  frontend: { claude: 5, deepseek: 4, qwen: 3, gpt: 3, glm: 3, spark: 2 },
  backend: { claude: 5, deepseek: 4, gpt: 4, qwen: 3, glm: 3, spark: 2 },
  data: { deepseek: 5, gpt: 4, qwen: 4, claude: 3, glm: 2, spark: 2 },
  qa: { claude: 5, deepseek: 4, gpt: 4, glm: 3, qwen: 3, spark: 2 },
  ops: { deepseek: 4, qwen: 4, glm: 3, gpt: 3, claude: 3, spark: 2 },
  security: { claude: 5, deepseek: 4, gpt: 4, qwen: 3, glm: 3, spark: 2 },
  docs: { claude: 5, gpt: 5, glm: 3, qwen: 3, deepseek: 2, spark: 2 },
  chair: { gpt: 5, claude: 5, deepseek: 3, glm: 3, qwen: 3, spark: 2 },
  custom: { gpt: 3, claude: 3, deepseek: 3, glm: 3, qwen: 3, spark: 3 },
}

export function familyOf(model) {
  const text = String(model ?? '')
  return FAMILIES.find((f) => f.match.test(text)) ?? { key: 'custom', label: '通用', strengths: [], sources: [SOURCES.local] }
}

export function roleFit(roleId, familyKey) {
  const table = ROLE_FIT[roleId] ?? ROLE_FIT.custom
  return table[familyKey] ?? 2
}

/** 列出某个 API 背后的模型：custom 走 GET /models，引擎接口走 ctx.llm.listModels。 */
export async function listModels(api, ctx, { timeoutMs = 20000 } = {}) {
  if (api.source === 'dsh') {
    const fn = ctx?.llm?.listModels
    if (typeof fn === 'function') {
      try {
        const list = await fn.call(ctx.llm, api.provider)
        const ids = (Array.isArray(list) ? list : []).map((m) => (typeof m === 'string' ? m : m?.id)).filter(Boolean)
        if (ids.length > 0) return ids
      } catch {}
    }
    return api.model ? [api.model] : []
  }
  const base = String(api.baseURL ?? '').trim().replace(/\/+$/, '')
  if (!base) throw new Error('这个窗口没填 Base URL')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(base.replace(/\/chat\/completions$|\/responses$/, '') + '/models', {
      headers: api.apiKey ? { authorization: 'Bearer ' + String(api.apiKey).trim() } : {},
      signal: ctrl.signal,
    })
    if (!res.ok) throw new Error('接口返回 ' + res.status + '，检查 Base URL 和 Key')
    const json = await res.json().catch(() => undefined)
    const ids = (Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : [])
      .map((m) => (typeof m === 'string' ? m : m?.id ?? m?.name))
      .filter(Boolean)
    if (ids.length === 0) throw new Error('这个接口没有返回模型列表')
    return ids
  } catch (error) {
    const msg = String(error?.name === 'AbortError' ? '检测超时' : error?.message ?? error)
    throw new Error(msg.slice(0, 160))
  } finally { clearTimeout(timer) }
}

/**
 * 给每个岗位挑模型家族：贪心分配，兼顾契合度和负载均衡（同一窗口的模型可以挂多个岗位）。
 * 返回 [{ roleId, roleName, apiId, apiLabel, model, family, score, reasons, sources }]
 */
export function recommendAssignments(cfg, modelsByApi) {
  const apis = cfg.apis.filter((a) => a.enabled)
  const seats = []
  for (const api of apis) {
    const models = modelsByApi?.[api.id]?.length ? modelsByApi[api.id] : [api.model]
    for (const model of models) {
      const family = familyOf(model)
      seats.push({ api, model, family })
    }
  }
  if (seats.length === 0) return []
  const used = new Map()
  const out = []
  const roles = cfg.roles.filter((r) => r.id !== 'chair')
  for (const role of [...roles, ...cfg.roles.filter((r) => r.id === 'chair')]) {
    let best
    for (const seat of seats) {
      const score = roleFit(role.id, seat.family.key) - (used.get(seat.model) ?? 0) * 0.4
      if (!best || score > best.score) best = { seat, score }
    }
    if (!best) continue
    used.set(best.seat.model, (used.get(best.seat.model) ?? 0) + 1)
    out.push({
      roleId: role.id,
      roleName: role.name,
      apiId: best.seat.api.id,
      apiLabel: best.seat.api.label,
      model: best.seat.model,
      family: best.seat.family.label,
      score: Math.round(roleFit(role.id, best.seat.family.key) * 10) / 10,
      reasons: best.seat.family.strengths.slice(0, 3),
      sources: best.seat.family.sources,
    })
  }
  return out
}

export function applyAssignments(cfg, assignments) {
  for (const item of assignments) {
    const role = cfg.roles.find((r) => r.id === item.roleId)
    if (role) role.apiId = item.apiId
  }
  return cfg
}

export function recommendNodes(assignments) {
  return assignments.slice(0, 13).map((item) => ({
    type: 'stack',
    style: { card: 'surface' },
    children: [
      { type: 'row', children: [
        { type: 'badge', text: String(item.roleName).slice(0, 10), tone: 'info' },
        { type: 'text', text: item.apiLabel + ' · ' + item.family, tone: 'muted' },
      ] },
      { type: 'text', text: '模型 ' + String(item.model).slice(0, 48) + '｜契合度 ' + item.score + '/5' },
      { type: 'text', text: '擅长：' + item.reasons.join('、'), tone: 'muted' },
      { type: 'text', text: '依据：' + item.sources.map((s) => s.cred + ' ' + s.title).join('；'), tone: 'muted' },
    ],
  }))
}
