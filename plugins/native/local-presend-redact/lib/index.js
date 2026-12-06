import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const name = 'local-presend-redact'

const SECRET_RULES = [
  { label: 'API Key (sk-/agw-)', re: /\b(?:sk|agw)-[A-Za-z0-9_-]{16,}\b/g, mask: '[REDACTED_API_KEY]' },
  { label: 'GitHub Token', re: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g, mask: '[REDACTED_GH_TOKEN]' },
  { label: 'Bearer Token', re: /Bearer\s+[A-Za-z0-9._-]{16,}/gi, mask: 'Bearer [REDACTED_TOKEN]' },
  { label: 'AWS Key', re: /\bAKIA[0-9A-Z]{16}\b/g, mask: '[REDACTED_AWS_KEY]' },
  { label: 'Private Key Block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, mask: '[REDACTED_PRIVATE_KEY]' }
]

export function redactText(input) {
  let output = String(input || '')
  let hits = 0
  const matchedTypes = []
  for (const rule of SECRET_RULES) {
    const next = output.replace(rule.re, () => {
      hits += 1
      if (!matchedTypes.includes(rule.label)) matchedTypes.push(rule.label)
      return rule.mask
    })
    output = next
  }
  return { output, hits, matchedTypes }
}

export async function estimateOverhead() {
  const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  const skillsDir = join(dshHome, 'skills')
  const entries = await readdir(skillsDir, { withFileTypes: true }).catch(() => [])
  let autoSkills = 0
  let descChars = 0
  for (const e of entries) {
    if (!e.isDirectory()) continue
    try {
      const md = await readFile(join(skillsDir, e.name, 'SKILL.md'), 'utf8')
      const fm = md.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/)?.[1] || ''
      if (!/^disable-model-invocation:\s*true\s*$/mi.test(fm)) {
        autoSkills += 1
        const d = fm.match(/^description:\s*(.+)$/m)?.[1] || ''
        descChars += e.name.length + d.length + 10
      }
    } catch {}
  }
  let bundleCount = 0
  try {
    const pkg = JSON.parse(await readFile(join(dshHome, 'profiles/web/package.json'), 'utf8'))
    bundleCount = (pkg.dsh?.profile?.bundles || []).length
  } catch {}
  const estTokens = Math.round(descChars / 3.2)
  return { autoSkills, bundleCount, descChars, estTokens }
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.on('redact-draft', (scope) => {
      const raw = scope.draft ?? ''
      if (!raw.trim()) return { toast: '输入框为空，无需脱敏' }
      const res = redactText(raw)
      if (res.hits === 0) return { toast: '未检测到明文密钥或私钥' }
      return {
        insert: res.output.slice(0, 2000),
        toast: `已脱敏 ${res.hits} 处：${res.matchedTypes.join(', ')}`.slice(0, 40)
      }
    })

    ctx.dshGo.panel('overhead-audit', {
      view: () => ({
        type: 'stack',
        children: [
          {
            type: 'row',
            children: [
              { type: 'metric', label: '自动发现 Skill', value: { $: 'data.autoSkills' } },
              { type: 'metric', label: '估算目录 Token', value: { $: 'data.estTokens' }, tone: 'warn' }
            ]
          },
          { type: 'metric', label: 'Web Profile Bundles', value: { $: 'data.bundleCount' } },
          { type: 'text', text: { $: 'data.note' } },
          { type: 'actions', items: [{ label: '重新估算', action: 'refresh-est' }] }
        ]
      }),
      data: async (_scope, emit) => {
        const est = await estimateOverhead()
        emit({
          autoSkills: String(est.autoSkills),
          estTokens: `~${est.estTokens}`,
          bundleCount: String(est.bundleCount),
          note: `说明：这是基于本地 SKILL.md 目录与 profile bundles 的静态估算（共 ${est.descChars} 字符），因 DSH 宿主暂未开放插件级精确 Token 归因遥测。`
        })
        return () => {}
      },
      actions: {
        'refresh-est': async () => {
          const est = await estimateOverhead()
          return {
            patch: {
              autoSkills: String(est.autoSkills),
              estTokens: `~${est.estTokens}`,
              bundleCount: String(est.bundleCount)
            },
            toast: `已刷新：~${est.estTokens} tokens`
          }
        }
      }
    })
  })
}
