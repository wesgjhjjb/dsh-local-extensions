// 假上下文单元测试：验证注入位置、内容关键句与幂等注册。
import assert from 'node:assert/strict'
import { apply, inject, name } from '../lib/index.js'

const sections = []
const ctx = {
  effect(fn) { const dispose = fn(); return () => dispose?.() },
  systemPrompt: {
    getSectionOrder(key) {
      assert.equal(key, 'TEAM_POLICY')
      return 600
    },
    section(section) {
      assert.ok(!sections.some((s) => s.name === section.name), 'duplicate section name')
      sections.push(section)
      return () => {}
    },
  },
}
assert.deepEqual(inject, ['systemPrompt'])
assert.equal(name, 'local-team-trigger')
apply(ctx)
assert.equal(sections.length, 1)
const [section] = sections
assert.equal(section.name, 'team:trigger')
assert.equal(section.order, 601)
for (const phrase of ['spawn_teammate', 'team_task_create 2-4', 'team_task_list', 'Do not do the whole task serially', 'send_message']) {
  assert.ok(section.text.includes(phrase), 'missing phrase: ' + phrase)
}
assert.ok(section.text.length < 1600, 'prompt section too long: ' + section.text.length)
console.log('PASS section order=601 length=' + section.text.length)
