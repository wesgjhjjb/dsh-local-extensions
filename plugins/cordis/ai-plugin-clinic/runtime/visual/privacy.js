import { dirname, relative, isAbsolute } from 'node:path';

export function redactText(value) {
  return String(value)
    .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '[REDACTED_AUTH]')
    .replace(/\b(?:sk|pk|ghp|github_pat|xox[baprs])[-_][A-Za-z0-9_-]{12,}/g, '[REDACTED_TOKEN]')
    .replace(
      /((?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|authorization|credential)\s*["']?\s*[:=]\s*["']?)([^\s"'`,;}]+)/gi,
      '$1[REDACTED]',
    )
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1[REDACTED]@')
    .replace(/([?&](?:token|key|secret|password|auth)=)[^&\s)]+/gi, '$1[REDACTED]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    .replace(/(?<![\dA-Fa-f])(?:\+86[- ]?)?1[3-9]\d{9}(?![\dA-Fa-f])/g, '[REDACTED_PHONE]');
}
export function sanitize(value) {
  if (typeof value === 'string') return redactText(value);
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !['__proto__', 'constructor', 'prototype'].includes(key))
        .map(([key, item]) => [
          key,
          /^(?:apiKey|token|password|secret|authorization|credentials)$/i.test(key)
            ? '[REDACTED]'
            : sanitize(item),
        ]),
    );
  return value;
}
export function exportSafe(report) {
  const bases = [
    ...new Set(
      [
        ...(report.coverage?.roots ?? []).map(r => r.path),
        ...(report.objects ?? []).map(o => o.path && dirname(o.path)),
      ].filter(p => typeof p === 'string' && isAbsolute(p)),
    ),
  ].sort((a, b) => b.length - a.length);
  const aliases = bases.map((path, i) => [path, `<source-${String(i + 1).padStart(2, '0')}>`]);
  function visit(value) {
    if (typeof value === 'string') {
      let result = redactText(value);
      for (const [path, alias] of aliases) result = result.split(path).join(alias);
      return result
        .replace(/\b[A-Za-z]:[\\/][^\s"'<>`|,)\]]+/g, '<local-path>')
        .replace(/\\\\[^\s"'<>`|,)\]]+/g, '<local-path>')
        .replace(
          /\/(?:Users|Volumes|root|home|sdcard|storage|private|data|opt|tmp|var)\/(?:[^\s"'<>`|,)\]]+)/g,
          '<local-path>',
        );
    }
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, visit(v)]));
    return value;
  }
  return {
    ...visit(sanitize(report)),
    privacy: {
      redacted: true,
      paths: 'aliased',
      note: '自动脱敏可能遗漏，分享前请人工检查；未包含完整 Skill 正文、凭据或日志。',
    },
  };
}
export function markdownReport(report) {
  const safe = exportSafe(report),
    lines = [
      '# AI 插件急诊室扫描报告',
      '',
      `扫描：${safe.id}`,
      `时间：${safe.startedAt} → ${safe.finishedAt}`,
      `状态：${safe.status}；规则：${safe.ruleVersion}`,
      `范围：${safe.scope}`,
      '',
      '## 支持范围与限制',
      '',
      '只读本地静态检查；未运行被检代码、未联网、未调用模型、未执行动态试修或恢复。',
      '未知读入/调用状态不代表已发生。自动脱敏可能遗漏，分享前请检查。',
      '',
      '## 覆盖',
      '',
    ];
  for (const root of safe.coverage?.roots ?? [])
    lines.push(
      `- ${root.path}：${root.kind} / ${root.scope} / ${root.status}${root.reason ? ' — ' + root.reason : ''}`,
    );
  for (const gap of safe.coverage?.gaps ?? [])
    lines.push(`- 缺口：${typeof gap === 'string' ? gap : JSON.stringify(gap)}`);
  for (const skip of safe.coverage?.skipped ?? [])
    lines.push(`- 跳过：${typeof skip === 'string' ? skip : JSON.stringify(skip)}`);
  lines.push('', '## 对象清单', '');
  for (const obj of safe.objects ?? [])
    lines.push(
      `- ${obj.kind} ${obj.name}；${obj.scope}；${obj.path ?? '运行清单'}；指纹 ${obj.fingerprint ?? '未知'}；状态 ${JSON.stringify(obj.states ?? {})}`,
    );
  lines.push('', '## 问题与建议', '');
  for (const issue of safe.issues ?? []) {
    lines.push(
      `### ${issue.title}`,
      '',
      `规则 ${issue.ruleId}；严重度 ${issue.severity}；证据 ${issue.evidenceLevel}；处理 ${issue.disposition ?? 'open'}`,
      `作用域 ${issue.scope}；指纹 ${issue.fingerprint}`,
      `影响：${issue.impact}`,
      '',
    );
    for (const e of issue.evidence ?? [])
      lines.push(
        `- ${e.path ?? 'runtime'}:${e.line ?? '?'} — ${String(e.excerpt ?? '').replace(/\n/g, ' ')}${e.fingerprint ? ' [' + e.fingerprint + ']' : ''}`,
      );
    for (const gap of issue.gaps ?? []) lines.push(`- 待验证：${gap}`);
    for (const s of issue.suggestions ?? [])
      lines.push(
        `- ${s.title}：${s.action}；验收：${s.verification}${s.restore ? '；恢复：' + s.restore : ''}`,
      );
    lines.push('');
  }
  lines.push(
    '## 未执行事项',
    '',
    '动态复现、实际请求重演、自动停用/合并、付费 AI 分析、试修应用及一键回退均未开放。',
  );
  return lines.join('\n') + '\n';
}
