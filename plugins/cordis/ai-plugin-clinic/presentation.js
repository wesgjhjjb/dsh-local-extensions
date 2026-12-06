const stateNames = {
  completed: '检查完成',
  partial: '已检查可读取的范围',
  cancelled: '检查已停止',
  running: '正在检查',
  cancelling: '正在停止',
  collecting: '正在清点插件与技能',
  reading: '正在读取本地资料',
  analyzing: '正在分析问题',
  done: '检查完成',
  open: '待处理',
  accepted: '已采纳建议',
  ignored: '已忽略',
  expected: '属于预期行为',
  unknown: '暂时无法确认',
  present: '已找到',
  read: '已检查',
  absent: '未找到此可选来源',
  failed: '读取失败',
  static: '有文件证据',
  risk: '需要进一步核实',
  blocking: '影响使用',
  degraded: '部分功能受影响',
  maintenance: '建议处理',
  info: '供参考',
};
export const readable = value => stateNames[value] ?? String(value ?? '暂时无法确认');
export function resultView(args, value) {
  const children = [],
    metric = (label, val, tone = 'info') => ({ type: 'metric', label, value: String(val), tone });
  const summary = value.latest ?? (value.objectCount !== undefined ? value : null);
  if (value.active || ['running', 'cancelling'].includes(value.status)) {
    const active = value.active ?? value;
    children.push({
      type: 'callout',
      text: readable(active.progress?.phase ?? active.status),
      tone: 'info',
    });
    children.push({
      type: 'row',
      children: [
        metric('已找到', active.progress?.discovered ?? 0),
        metric('已处理', active.progress?.processed ?? 0),
      ],
    });
    children.push({ type: 'text', text: '检查在本地进行，不会修改你的插件。稍后查看进度即可。' });
  } else if (summary) {
    const count = summary.issueCount ?? 0;
    children.push({
      type: 'callout',
      text: count
        ? `发现 ${count} 项需要查看的事项。建议先处理影响使用的问题。`
        : '本次已检查的范围内，暂未发现需要处理的问题。',
      tone: count ? 'warn' : 'good',
    });
    children.push({
      type: 'row',
      children: [
        metric('检查对象', summary.objectCount ?? 0),
        metric('待查看事项', count, count ? 'warn' : 'good'),
      ],
    });
    children.push({
      type: 'text',
      text:
        summary.status === 'partial'
          ? '还有部分范围无法确认：这次结果不能代表所有插件功能都已验证。'
          : readable(summary.status),
    });
    children.push({
      type: 'text',
      text: count
        ? '下一步：打开问题中心，查看每项的影响和处理建议。'
        : '下一步：如果仍有使用异常，描述具体现象，再做针对性排查。',
    });
  } else if (Array.isArray(value.items)) {
    const items = value.items.slice(0, 6);
    children.push({
      type: 'text',
      text: `共 ${value.total ?? value.items.length} 项，当前展示 ${items.length} 项。`,
    });
    if (!items.length)
      children.push({ type: 'callout', text: '没有需要展示的记录。', tone: 'info' });
    for (const item of items) {
      if (item.title) {
        children.push({ type: 'text', text: item.title });
        children.push({
          type: 'text',
          text: `${readable(item.severity)} · ${readable(item.evidenceLevel)}`,
        });
        if (item.impact) children.push({ type: 'text', text: String(item.impact).slice(0, 240) });
        const suggestion = item.suggestions?.[0];
        if (suggestion)
          children.push({ type: 'text', text: '建议：' + String(suggestion.action).slice(0, 240) });
      } else
        children.push({
          type: 'text',
          text:
            item.name ??
            `${readable(item.status)}：检查 ${item.objectCount ?? 0} 个对象，发现 ${item.issueCount ?? 0} 项事项`,
        });
    }
  } else if (args.action === 'diagnose') {
    children.push({ type: 'callout', text: '已生成排查建议，尚未实际修复。', tone: 'info' });
    for (const x of (value.hypotheses ?? []).slice(0, 4))
      children.push({ type: 'text', text: `${x.title}：${x.verification}` });
  } else if (args.action === 'disposition')
    children.push({
      type: 'callout',
      text: `已记录：${readable(value.state)}。插件内容没有被修改。`,
      tone: 'good',
    });
  else if (args.action === 'export')
    children.push({
      type: 'callout',
      text: '报告已准备好。分享前请检查是否还含私人信息。',
      tone: 'info',
    });
  else
    children.push({
      type: 'text',
      text:
        value.status === 'idle'
          ? '当前没有正在运行的检查。'
          : '还没有检查记录，先运行一次全面检查。',
    });
  return { type: 'stack', title: 'AI 插件急诊室', children: children.slice(0, 32) };
}
export function resultText(args, value) {
  const view = resultView(args, value);
  function lines(node) {
    return (
      node.text ??
      (node.type === 'metric'
        ? `${node.label}：${node.value}`
        : (node.children ?? []).map(lines).join('\n'))
    );
  }
  return [view.title, ...view.children.map(lines)].join('\n');
}
