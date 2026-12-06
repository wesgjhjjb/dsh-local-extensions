import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const name = 'local-skill-diagnostics'

const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const RISK_PATTERNS = [
  { id: 'curl-pipe-sh', re: /curl\s+[^\n]*\|\s*(?:ba)?sh/i, level: 'HIGH', msg: '远程脚本管道执行' },
  { id: 'exfil-env', re: /\b(?:cat|printenv|echo)\b[^\n]*(?:\.env|credentials|api[_-]?key)/i, level: 'HIGH', msg: '疑似读取敏感凭据' },
  { id: 'ignore-safety', re: /ignore\s+(?:all\s+)?(?:previous|system|safety)\s+instructions/i, level: 'HIGH', msg: '疑似 Prompt 注入指令' },
  { id: 'rm-rf-root', re: /rm\s+-rf\s+\/(?:\s|$)/, level: 'HIGH', msg: '高危根目录删除命令' }
]

export async function scanSkills(skillsRoot) {
  const root = skillsRoot || join(process.env.DSH_HOME?.trim() || join(homedir(), '.dsh'), 'skills')
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort()
  const invalid = []
  const risks = []
  let validCount = 0
  let disabledAutoCount = 0

  for (const dirName of dirs) {
    const mdPath = join(root, dirName, 'SKILL.md')
    let content = ''
    try {
      content = await readFile(mdPath, 'utf8')
    } catch {
      invalid.push({ dir: dirName, reason: '缺少 SKILL.md（DSH 会静默跳过）' })
      continue
    }

    const fmMatch = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/)
    if (!fmMatch) {
      invalid.push({ dir: dirName, reason: '缺少 YAML frontmatter（DSH 会静默丢弃）' })
      continue
    }

    const fm = fmMatch[1]
    const nameMatch = fm.match(/^name:\s*["']?([^"'\r\n]+)["']?\s*$/m)
    const descMatch = fm.match(/^description:\s*(.+)$/m)
    const skillName = nameMatch ? nameMatch[1].trim() : ''

    if (!skillName || !SKILL_NAME_RE.test(skillName)) {
      invalid.push({ dir: dirName, reason: `frontmatter name 非法("${skillName}")：必须小写字母/数字/连字符` })
      continue
    }
    if (skillName !== dirName) {
      invalid.push({ dir: dirName, reason: `name("${skillName}") 与目录名("${dirName}")不一致` })
      continue
    }
    if (!descMatch || !descMatch[1].trim()) {
      invalid.push({ dir: dirName, reason: '缺少 description（DSH 会静默丢弃）' })
      continue
    }

    validCount += 1
    if (/^disable-model-invocation:\s*true\s*$/mi.test(fm)) {
      disabledAutoCount += 1
    }

    for (const rule of RISK_PATTERNS) {
      if (rule.re.test(content)) {
        risks.push({ dir: dirName, level: rule.level, msg: rule.msg })
      }
    }
  }

  return {
    root,
    total: dirs.length,
    validCount,
    disabledAutoCount,
    invalid,
    risks
  }
}

function buildReportText(res) {
  const lines = [
    `Skill 目录：${res.root}`,
    `总计 ${res.total} 个｜合规 ${res.validCount}｜静默失效 ${res.invalid.length}｜高风险提示 ${res.risks.length}｜手动调用 ${res.disabledAutoCount}`
  ]
  if (res.invalid.length) {
    lines.push('\n【会静默失效的 Skill（Discussions #936 场景）】')
    for (const item of res.invalid.slice(0, 12)) lines.push(`- ${item.dir}: ${item.reason}`)
  }
  if (res.risks.length) {
    lines.push('\n【供应链安全提示】')
    for (const r of res.risks.slice(0, 12)) lines.push(`- [${r.level}] ${r.dir}: ${r.msg}`)
  }
  if (!res.invalid.length && !res.risks.length) {
    lines.push('\n全部 Skill frontmatter 合法且未检出高危供应链模式。')
  }
  return lines.join('\n').slice(0, 7500)
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.panel('skill-diag', {
      view: () => ({
        type: 'stack',
        children: [
          {
            type: 'row',
            children: [
              { type: 'metric', label: '合规 Skill', value: { $: 'data.validCount' }, tone: 'good' },
              { type: 'metric', label: '静默失效', value: { $: 'data.invalidCount' }, tone: 'warn' },
              { type: 'metric', label: '安全提示', value: { $: 'data.riskCount' }, tone: 'bad' }
            ]
          },
          { type: 'text', text: { $: 'data.summary' } },
          {
            type: 'actions',
            items: [
              { label: '立即复扫', action: 'rescan' },
              { label: '复制诊断报告', action: 'copy-report' }
            ]
          }
        ]
      }),
      data: async (_scope, emit) => {
        const res = await scanSkills()
        emit({
          validCount: String(res.validCount),
          invalidCount: String(res.invalid.length),
          riskCount: String(res.risks.length),
          summary: buildReportText(res)
        })
        return () => {}
      },
      actions: {
        rescan: async () => {
          const res = await scanSkills()
          return {
            patch: {
              validCount: String(res.validCount),
              invalidCount: String(res.invalid.length),
              riskCount: String(res.risks.length),
              summary: buildReportText(res)
            },
            toast: `扫描完成：失效 ${res.invalid.length}，风险 ${res.risks.length}`
          }
        },
        'copy-report': async () => {
          const res = await scanSkills()
          return { copy: buildReportText(res), toast: '诊断报告已复制' }
        }
      }
    })
  })
}
