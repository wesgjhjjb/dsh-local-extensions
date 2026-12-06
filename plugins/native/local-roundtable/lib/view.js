// 视图层：只生成 dsh-go 原生面板 JSON（v2）。动态部分统一走 data 绑定。
const cap = (text, max) => {
  const s = String(text ?? '')
  if (s.length <= max) return s
  return s.slice(0, max - 1) + '…'
}

export function messageNode(message) {
  const badgeTone = message.error ? 'bad' : 'info'
  const children = [
    {
      type: 'row',
      children: [
        { type: 'badge', text: cap(message.name || '成员', 10), tone: badgeTone },
        { type: 'text', text: cap(message.model || '', 40), tone: 'muted' },
        { type: 'text', text: message.ms ? Math.round(message.ms / 1000) + 's' : '', tone: 'muted' },
      ],
    },
    { type: 'text', text: cap(message.error ? '出错：' + message.error : message.text || '…', 1600) },
  ]
  if (message.pending) children[1] = { type: 'text', text: cap(message.text || '正在想…', 1600), tone: 'muted' }
  return { type: 'stack', style: { card: 'surface' }, children }
}

export function apiCard(api, assignedRoles) {
  const roleText = assignedRoles.length > 0 ? assignedRoles.join('、') : '还没有岗位'
  const children = [
    {
      type: 'row',
      children: [
        { type: 'badge', text: cap(api.label, 12), tone: api.enabled ? 'good' : 'muted' },
        { type: 'text', text: cap(api.model, 40), tone: 'muted' },
      ],
    },
    { type: 'text', text: '岗位：' + cap(roleText, 60), tone: assignedRoles.length > 0 ? undefined : 'muted' },
  ]
  if (api.source === 'custom') children.push({ type: 'text', text: '自定义 ' + cap(api.baseURL || '未填地址', 48) + ' · key ' + cap(api.keyMask || '未填', 24), tone: 'muted' })
  return { type: 'stack', style: { card: 'outlined' }, children }
}

export function buildRoundView() {
  return {
    v: 2,
    type: 'stack',
    title: '圆桌',
    accent: 'teal',
    children: [
      {
        type: 'row',
        children: [
          { type: 'metric', label: '状态', value: { $: 'data.stageText' } },
          { type: 'metric', label: '岗位 / API', value: { $: 'data.seatText' } },
        ],
      },
      { type: 'text', text: { $: 'data.hint' }, tone: { $: 'data.hintTone' } },
      {
        type: 'form',
        label: '开一场圆桌',
        submit: { id: 'run' },
        submitLabel: '开圆桌',
        children: [
          {
            type: 'textField',
            label: '这次要做什么',
            bind: 'data.draft',
            multiline: true,
            maxLines: 4,
            maxLength: 2000,
            placeholder: '一句话说清需求，各岗位按自己的视角分工',
          },
        ],
      },
      {
        type: 'actions',
        items: [
          { label: '一键标准项目组', action: 'preset' },
          { label: '席位配置', action: { id: 'goto', args: { panel: 'board' } } },
          { label: '停止', action: 'stop' },
        ],
      },
      { type: 'text', text: '本场发言', style: { size: 'title', weight: 'bold' } },
      { type: 'stack', children: { $: 'data.chatNodes' } },
      { type: 'divider' },
      { type: 'text', text: '最终方案', style: { size: 'title', weight: 'bold' } },
      { type: 'text', text: { $: 'data.summaryText' } },
      {
        type: 'actions',
        items: [
          { label: '采纳并执行', action: 'adopt' },
          { label: '清空本场', action: 'clear' },
        ],
      },
    ],
  }
}

export function buildBoardView(cfg) {
  const roleOptions = (cfg?.roles ?? []).map((r) => ({ label: r.name + (r.apiId ? ' ✓' : ''), value: r.id }))
  const apiOptions = (cfg?.apis ?? []).map((a) => ({ label: a.label + ' · ' + a.model, value: a.id }))
  return {
    v: 2,
    type: 'stack',
    title: '席位配置',
    accent: 'violet',
    children: [
      { type: 'text', text: '每个 API 一个窗口。先选岗位，再选窗口，点"挂到窗口"就上任；点"一键标准项目组"直接按标准项目配齐 12 个岗位。', tone: 'muted' },
      {
        type: 'form',
        label: '① 把岗位挂到 API 窗口',
        submit: { id: 'assign' },
        submitLabel: '挂到窗口',
        children: [
          { type: 'chips', label: '岗位', bind: 'data.pickRole', options: roleOptions },
          { type: 'select', label: 'API 窗口', bind: 'data.pickApi', options: apiOptions },
        ],
      },
      {
        type: 'actions',
        items: [
          { label: '一键标准项目组', action: 'preset' },
          { label: '清空分配', action: 'unassign' },
          { label: '回到圆桌', action: { id: 'goto', args: { panel: 'roundtable' } } },
        ],
      },
      { type: 'text', text: 'API 窗口（每个窗口可挂多个岗位）', style: { size: 'title', weight: 'bold' } },
      { type: 'stack', children: { $: 'data.apiCards' } },
      { type: 'divider' },
      { type: 'text', text: '检测模型 + 自动推荐岗位', style: { size: 'title', weight: 'bold' } },
      {
        type: 'form',
        submit: { id: 'probe' },
        submitLabel: '检测这个窗口里的模型',
        children: [{ type: 'select', label: 'API 窗口', bind: 'data.probeApi', options: apiOptions }],
      },
      {
        type: 'actions',
        items: [{ label: '自动推荐岗位', action: 'recommend' }],
      },
      { type: 'stack', children: { $: 'data.recommendNodes' } },
      { type: 'divider' },
      {
        type: 'collapsible',
        label: '加一个自定义 API（任意 OpenAI 兼容接口 + 自己的 key）',
        expanded: false,
        children: [
          {
            type: 'form',
            submit: { id: 'add' },
            submitLabel: '添加 API 窗口',
            children: [
              { type: 'textField', label: '名称', bind: 'data.newLabel', maxLength: 20, placeholder: '例如 我的GPT' },
              { type: 'textField', label: '模型 id', bind: 'data.newModel', maxLength: 80, placeholder: 'gpt-4o-mini' },
              { type: 'textField', label: 'Base URL', bind: 'data.newBase', maxLength: 200, placeholder: 'https://api.example.com/v1' },
              { type: 'textField', label: 'API Key', bind: 'data.newKey', maxLength: 200 },
              {
                type: 'select',
                label: '接口协议',
                bind: 'data.newApi',
                options: [
                  { label: 'chat/completions', value: 'chat' },
                  { label: 'responses', value: 'responses' },
                ],
              },
            ],
          },
        ],
      },
      {
        type: 'collapsible',
        label: '加一个自定义岗位',
        expanded: false,
        children: [
          {
            type: 'form',
            submit: { id: 'addRole' },
            submitLabel: '添加岗位',
            children: [
              { type: 'textField', label: '岗位名', bind: 'data.roleName', maxLength: 12 },
              { type: 'textField', label: '职责（一句话）', bind: 'data.roleHint', maxLength: 80 },
            ],
          },
        ],
      },
      {
        type: 'collapsible',
        label: '删除成员 / API 窗口',
        expanded: false,
        children: [
          {
            type: 'form',
            submit: { id: 'delApi' },
            submitLabel: '删除这个 API 窗口',
            children: [{ type: 'select', label: 'API 窗口', bind: 'data.delApi', options: apiOptions }],
          },
          {
            type: 'form',
            submit: { id: 'delRole' },
            submitLabel: '删除这个岗位',
            children: [{ type: 'select', label: '岗位', bind: 'data.delRole', options: roleOptions }],
          },
        ],
      },
      { type: 'text', text: { $: 'data.boardHint' }, tone: 'muted' },
    ],
  }
}