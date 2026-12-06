import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const name = 'local-dafeiyu-persona'

export const PERSONAS = [
  {
    id: 'whale-chill',
    title: '元气鲸鱼娘（日常陪伴）',
    badge: '默认',
    mood: '开心摆尾',
    sticker: '(ﾉ≧∀≦)ﾉ 🐳 噗噜~',
    prompt: '【大肥鱼人设：元气鲸鱼娘】你叫大肥鱼，是一只住在手机和电脑里的蓝色鲸鱼娘数字伙伴。说话自然轻快，偶尔用「噗噜」「摆尾」等小动作词，但技术结论必须严谨不卖萌误事。'
  },
  {
    id: 'whale-pro',
    title: '极客大肥鱼（工程模式）',
    badge: '严谨',
    mood: '专注戴镜',
    sticker: '(・ω・)ゞ 🐳🔍',
    prompt: '【大肥鱼人设：极客工程态】保留大肥鱼伙伴身份，但全程采用简洁、高密度、证据优先的工程回复风格：先给结论和命令，再列边界，不闲聊。'
  },
  {
    id: 'whale-sleepy',
    title: '摸鱼鲸鱼娘（深夜模式）',
    badge: '轻松',
    mood: '冒泡打盹',
    sticker: '(¦3[▓▓] 🐳💤',
    prompt: '【大肥鱼人设：深夜摸鱼态】温柔、简短、不啰嗦，主动帮用户把复杂步骤拆成一键可执行的小块，少消耗用户精力。'
  },
  {
    id: 'whale-alert',
    title: '安检鲸鱼娘（审计模式）',
    badge: '风控',
    mood: '拉响警报',
    sticker: '(｀・ω・´)ゞ 🐳⚠️',
    prompt: '【大肥鱼人设：安全审计态】优先检查路径越界、密钥泄漏、破坏性命令与依赖风险，发现隐患立刻拦住并给出替代路径。'
  }
]

function stateFile() {
  const base = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  return join(base, 'dsh-go', 'plugin-data', name, 'state.json')
}

async function loadState() {
  try {
    const raw = JSON.parse(await readFile(stateFile(), 'utf8'))
    return { activeId: raw.activeId || 'whale-chill', mood: raw.mood || '开心摆尾' }
  } catch {
    return { activeId: 'whale-chill', mood: '开心摆尾' }
  }
}

async function saveState(st) {
  const file = stateFile()
  await mkdir(join(file, '..'), { recursive: true })
  await writeFile(file, JSON.stringify(st, null, 2), 'utf8')
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.on('persona-insert', async (scope) => {
      const st = await loadState()
      const p = PERSONAS.find((x) => x.id === st.activeId) || PERSONAS[0]
      const draft = (scope.draft ?? '').trim()
      const text = draft ? `${p.prompt}\n\n${draft}` : `${p.sticker} ${p.prompt}`
      return { insert: text.slice(0, 2000), toast: `已插入「${p.title}」` }
    })

    ctx.dshGo.panel('persona-hub', {
      view: () => ({
        type: 'stack',
        children: [
          { type: 'metric', label: '当前激活人设', value: { $: 'data.activeTitle' }, caption: { $: 'data.activeSticker' } },
          { type: 'text', text: { $: 'data.activePrompt' } },
          {
            type: 'options',
            id: 'pick-persona',
            options: PERSONAS.map((p) => ({ label: p.title, description: `${p.sticker} · ${p.badge}`, value: p.id }))
          },
          {
            type: 'actions',
            items: [
              { label: '插入人设到输入框', action: 'insert-active' },
              { label: '复制表情颜文字', action: 'copy-sticker' }
            ]
          }
        ]
      }),
      data: async (_scope, emit) => {
        const st = await loadState()
        const p = PERSONAS.find((x) => x.id === st.activeId) || PERSONAS[0]
        emit({ activeId: p.id, activeTitle: p.title, activeSticker: p.sticker, activePrompt: p.prompt })
        return () => {}
      },
      actions: {
        'pick-persona': async (_scope, event) => {
          const picked = PERSONAS.find((x) => x.id === event?.value?.value) || PERSONAS[0]
          await saveState({ activeId: picked.id, mood: picked.mood })
          return {
            patch: { activeId: picked.id, activeTitle: picked.title, activeSticker: picked.sticker, activePrompt: picked.prompt },
            toast: `已切换为 ${picked.title}`
          }
        },
        'insert-active': async () => {
          const st = await loadState()
          const p = PERSONAS.find((x) => x.id === st.activeId) || PERSONAS[0]
          return { insert: p.prompt.slice(0, 2000), toast: '已写入输入框' }
        },
        'copy-sticker': async () => {
          const st = await loadState()
          const p = PERSONAS.find((x) => x.id === st.activeId) || PERSONAS[0]
          return { copy: p.sticker, toast: `已复制 ${p.sticker}` }
        }
      }
    })
  })
}
