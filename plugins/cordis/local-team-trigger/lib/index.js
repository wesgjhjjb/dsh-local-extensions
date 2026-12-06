// 引擎侧插件：在 Agent Teams 的团队策略之后补一段「何时该组队」的触发规则。
// 由系统提示层注入，所有模型/会话共享，不依赖用户级 AGENTS.md 的服从度。
export const name = 'local-team-trigger'
export const inject = ['systemPrompt']

const TRIGGER_TEXT = `Team trigger rule (apply whenever Agent Teams tools such as spawn_teammate and team_task_create are listed)

Decide before starting the main work, after at most one quick scouting step:
- Split when ANY is true: (1) two or more independent workstreams (research / implement / verify / write docs); (2) implementation and verification can proceed in parallel; (3) you expect more than about 10 tool calls, or changes across several files or modules; (4) the user asks to parallelize, to go faster, or not to carry the work alone.
- Do not split a small task that one clear step can finish; say so in one line and continue alone.
- When splitting, do it in this order: team_task_list -> team_task_create 2-4 acceptance-checkable tasks (subject, description, write scopes, blocked_by) -> spawn_teammate for the non-blocking ones (put task id, deliverable, and acceptance in the prompt) -> keep the critical path yourself -> wait_agent / team_task_list -> team_task_update complete for every task -> report who did what and the verification result.
- Do not do the whole task serially and split only at the end: the user watches the team panel stay empty while you work, so make the split visible within the first few steps.
- Keep the team small (1-3 teammates); steer an idle teammate with send_message instead of spawning more.`

export function apply(ctx) {
  const register = () => ctx.systemPrompt.section({
    name: 'team:trigger',
    order: ctx.systemPrompt.getSectionOrder('TEAM_POLICY') + 1,
    text: TRIGGER_TEXT,
  })
  if (typeof ctx.effect === 'function') ctx.effect(register, 'team-trigger.section()')
  else return register()
}
