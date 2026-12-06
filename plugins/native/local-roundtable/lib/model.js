const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 引擎的 provider 适配器是异步挂载的：调用前等它就位。 */
export async function waitProviders(ctx, provider, timeoutMs = 30000) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    let list = []
    try { list = (ctx.llm?.listProviders?.() ?? []).map((p) => (typeof p === 'string' ? p : p?.id)) } catch {}
    if (list.includes(provider)) return true
    await sleep(700)
  }
  return false
}

function block(text) { return [{ type: 'text', text }] }

/** 走引擎已配置的 provider（复用 App 里配好的 key）。 */
export async function callDsh(ctx, api, { system, messages, maxTokens = 1600, temperature = 0.7, signal, onDelta } = {}) {
  if (!ctx.llm?.stream) throw new Error('引擎还没准备好模型服务')
  const ok = await waitProviders(ctx, api.provider)
  if (!ok) throw new Error('引擎里没有 ' + api.provider + ' 这个接口')
  const started = Date.now()
  let text = ''
  let failure = ''
  const stream = ctx.llm.stream({
    provider: api.provider,
    model: api.model,
    ...(system ? { system } : {}),
    messages: messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: block(String(m.content ?? '')) })),
    temperature,
    maxTokens,
    ...(signal ? { signal } : {}),
  })
  for await (const chunk of stream) {
    if (!chunk || typeof chunk !== 'object') continue
    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
      text += chunk.text
      if (onDelta) { try { onDelta(chunk.text) } catch {} }
    } else if (chunk.type === 'finish') {
      const kind = chunk.reason?.kind
      if (kind === 'error' || kind === 'aborted') failure = chunk.reason?.failure?.message || kind
    }
  }
  if (failure && !text.trim()) throw new Error(String(failure).slice(0, 160))
  return { text: text.trim(), ms: Date.now() - started }
}

function endpoint(baseURL, suffix) {
  const base = String(baseURL ?? '').trim().replace(/\/+$/, '')
  if (!base) throw new Error('这个接口没填 Base URL')
  if (suffix === 'responses') return base.endsWith('/responses') ? base : base + '/responses'
  return /\/chat\/completions$/.test(base) ? base : base + '/chat/completions'
}

async function readSse(res, onDelta) {
  const reader = res.body?.getReader?.()
  let text = ''
  if (!reader) return text
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let cut
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const raw = buffer.slice(0, cut)
      buffer = buffer.slice(cut + 2)
      for (const line of raw.split('\n')) {
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (!data || data === '[DONE]') continue
        let json
        try { json = JSON.parse(data) } catch { continue }
        const delta =
          json?.choices?.[0]?.delta?.content ??
          json?.choices?.[0]?.text ??
          (json?.type === 'response.output_text.delta' ? json.delta : undefined) ??
          (typeof json?.delta === 'string' ? json.delta : undefined) ??
          json?.output_text
        if (typeof delta === 'string' && delta !== '') {
          text += delta
          if (onDelta) { try { onDelta(delta) } catch {} }
        }
        if (json?.type === 'response.completed' && json?.response?.output_text && !text) {
          text = String(json.response.output_text)
          if (onDelta) { try { onDelta(text) } catch {} }
        }
      }
    }
  }
  return text
}

/** 走用户自己填的 OpenAI 兼容接口（自带 key）。 */
export async function callCustom(api, { system, messages, maxTokens = 1600, temperature = 0.7, signal, timeoutMs = 120000, onDelta } = {}) {
  if (!String(api.baseURL ?? '').trim()) throw new Error('这个接口没填 Base URL')
  if (!String(api.apiKey ?? '').trim()) throw new Error('这个接口没填 API Key')
  const started = Date.now()
  const mode = api.api === 'responses' ? 'responses' : 'chat'
  const url = endpoint(api.baseURL, mode)
  const body = mode === 'responses'
    ? {
        model: api.model,
        input: messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: [{ type: 'input_text', text: String(m.content ?? '') }] })),
        ...(system ? { instructions: system } : {}),
        stream: true,
        max_output_tokens: maxTokens,
      }
    : {
        model: api.model,
        messages: [...(system ? [{ role: 'system', content: system }] : []), ...messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content ?? '') }))],
        stream: true,
        temperature,
        max_tokens: maxTokens,
      }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(new Error('接口超时')), Math.max(5000, Math.min(timeoutMs, 180000)))
  const onAbort = () => ctrl.abort(new Error('已取消'))
  if (signal) {
    if (signal.aborted) { clearTimeout(timer); throw new Error('已取消') }
    signal.addEventListener('abort', onAbort, { once: true })
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + String(api.apiKey).trim() },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 160)
      throw new Error('接口返回 ' + res.status + (detail ? '：' + detail : ''))
    }
    const type = String(res.headers.get('content-type') ?? '')
    let text = ''
    if (type.includes('text/event-stream')) {
      text = await readSse(res, onDelta)
    } else {
      const json = await res.json().catch(() => undefined)
      text = String(
        json?.choices?.[0]?.message?.content ??
        json?.choices?.[0]?.text ??
        json?.output_text ??
        (Array.isArray(json?.output) ? json.output.map((o) => (o?.content ?? []).map((c) => c?.text ?? '').join('')).join('') : '') ??
        '',
      )
      if (text && onDelta) { try { onDelta(text) } catch {} }
    }
    return { text: text.trim(), ms: Date.now() - started }
  } catch (error) {
    const msg = String(error?.name === 'AbortError' ? (error?.cause?.message ?? '已取消') : (error?.message ?? error))
    throw new Error(msg.length > 180 ? msg.slice(0, 180) : msg)
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener?.('abort', onAbort)
  }
}

export function makeCaller(ctx) {
  return async (api, req, opts = {}) => {
    if (api.source === 'custom') return callCustom(api, { ...req, ...opts })
    return callDsh(ctx, api, { ...req, ...opts })
  }
}
