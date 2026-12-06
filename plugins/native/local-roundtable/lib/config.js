import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, chmodSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const DATA_DIR = join(process.env.DSH_HOME?.trim() || join(homedir(), '.dsh'), 'dsh-go', 'data', 'roundtable')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const STATE_PATH = join(DATA_DIR, 'state.json')

/** 一个标准项目需要的岗位（12 个，覆盖产品→交付→评审）。 */
export const DEFAULT_ROLES = [
  { id: 'product', name: '产品经理', hint: '把需求变成清晰的用户故事、范围边界和验收标准' },
  { id: 'pm', name: '项目经理', hint: '排出里程碑、依赖顺序、风险与资源分配' },
  { id: 'arch', name: '架构师', hint: '给出系统结构、模块划分、关键取舍与技术风险' },
  { id: 'design', name: '设计', hint: '从交互与视觉体验角度给出界面结构与可用性意见' },
  { id: 'frontend', name: '前端', hint: '给出界面实现路径、状态管理、性能与兼容性要点' },
  { id: 'backend', name: '后端', hint: '给出接口、数据结构、并发与存储实现要点' },
  { id: 'data', name: '数据算法', hint: '给出数据链路、指标口径、模型或算法方案' },
  { id: 'qa', name: '测试', hint: '列出测试策略、关键用例、边界条件与回归风险' },
  { id: 'ops', name: '运维', hint: '给出部署、监控、容量、回滚与成本要点' },
  { id: 'security', name: '安全', hint: '指出权限、密钥、注入、越权与合规风险' },
  { id: 'docs', name: '文档交付', hint: '给出交付物清单、文档结构与验收材料' },
  { id: 'chair', name: '评审主持', hint: '综合各方发言，给出结论、分工表、风险与下一步' },
]

/** 引擎里已配置的 provider 优先，其次留空给自定义 API。 */
const API_CANDIDATES = [
  { label: 'GPT', source: 'dsh', provider: 'custom-xingchiapi', model: 'gpt-6.1-sol' },
  { label: 'Claude', source: 'dsh', provider: 'custom-xingchiapi', model: 'claude-sonnet-4.5' },
  { label: 'DeepSeek', source: 'dsh', provider: 'deepseek-official', model: 'deepseek-v4-pro' },
  { label: 'GLM', source: 'dsh', provider: 'custom-1', model: 'GLM-5.3-Flash' },
  { label: 'Qwen', source: 'dsh', provider: 'custom-1', model: 'qwen3.8-flash' },
  { label: 'Spark', source: 'dsh', provider: 'custom-2', model: 'spark-x2.6' },
]

const clone = (v) => JSON.parse(JSON.stringify(v))

export function emptyConfig() {
  return {
    v: 1,
    apis: API_CANDIDATES.map((a, i) => ({
      id: 'api-' + (i + 1), label: a.label, source: a.source,
      provider: a.provider, model: a.model,
      baseURL: '', apiKey: '', api: 'chat', enabled: true,
    })),
    roles: DEFAULT_ROLES.map((r) => ({ ...r, apiId: null })),
    presets: {},
  }
}

/** 按当前引擎实际存在的 provider 过滤默认 API 列表。 */
export function pruneConfig(cfg, availableProviders) {
  if (!Array.isArray(availableProviders) || availableProviders.length === 0) return cfg
  const set = new Set(availableProviders)
  for (const api of cfg.apis) {
    if (api.source === 'dsh' && api.provider && !set.has(api.provider)) api.enabled = false
  }
  return cfg
}

export function oneClickPreset(cfg) {
  const apis = cfg.apis.filter((a) => a.enabled)
  if (apis.length === 0) return cfg
  cfg.roles.forEach((role, i) => { role.apiId = apis[i % apis.length].id })
  return cfg
}

function ensureDir() {
  mkdirSync(DATA_DIR, { recursive: true })
}

function readJson(path) {
  try {
    if (!existsSync(path)) return undefined
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch { return undefined }
}

function writeJson(path, value) {
  ensureDir()
  const tmp = path + '.tmp'
  writeFileSync(tmp, JSON.stringify(value, null, 1), 'utf8')
  try { chmodSync(tmp, 0o600) } catch {}
  renameSync(tmp, path)
}

export function loadConfig() {
  const saved = readJson(CONFIG_PATH)
  if (!saved || !Array.isArray(saved.apis) || !Array.isArray(saved.roles)) return emptyConfig()
  const cfg = { ...emptyConfig(), ...saved }
  cfg.apis = cfg.apis.map((a) => ({ enabled: true, api: 'chat', ...a }))
  cfg.roles = cfg.roles.map((r) => ({ apiId: null, ...r }))
  return cfg
}

export function saveConfig(cfg) { writeJson(CONFIG_PATH, cfg) }

export function loadState() { return readJson(STATE_PATH) ?? {} }

export function saveState(state) {
  const keep = {}
  for (const [sid, v] of Object.entries(state)) {
    keep[sid] = {
      requirement: String(v.requirement ?? '').slice(0, 4000),
      summary: String(v.summary ?? '').slice(0, 12000),
      messages: (v.messages ?? []).slice(-6).map((m) => ({
        name: m.name, model: m.model, text: String(m.text ?? '').slice(0, 3000), ms: m.ms, error: m.error,
      })),
      at: v.at,
    }
  }
  writeJson(STATE_PATH, keep)
}

export function maskKey(key) {
  const s = String(key ?? '')
  if (s.length <= 8) return s ? '已配置' : ''
  return s.slice(0, 4) + '…' + s.slice(-4)
}

export function newId(prefix) { return prefix + '-' + Math.random().toString(36).slice(2, 8) }
export { clone }
