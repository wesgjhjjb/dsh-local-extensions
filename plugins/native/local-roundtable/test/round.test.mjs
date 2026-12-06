import test from 'node:test'
import assert from 'node:assert/strict'
import { runRound } from '../lib/round.js'

test('rejects an empty requirement before calling a model', async () => {
  let calls = 0

  await assert.rejects(
    runRound({
      roles: [{ id: 'arch', name: '架构师', apiId: 'api-1' }],
      apiOf: () => ({ enabled: true }),
      requirement: '  \u001b[31m \n ',
      callModel: async () => { calls += 1 },
    }),
    { message: '先写上这次要做什么' },
  )

  assert.equal(calls, 0)
})

test('isolates a speaker failure and still asks the chair for a summary', async () => {
  const events = []
  const calls = []
  const roles = [
    { id: 'chair', name: '主持人', apiId: 'api-chair' },
    { id: 'arch', name: '架构师', apiId: 'api-arch' },
    { id: 'qa', name: '测试评审', apiId: 'api-qa' },
  ]
  const result = await runRound({
    roles,
    apiOf: (id) => ({ id, model: id, enabled: true }),
    requirement: '设计一个可测试的发布流程',
    onEvent: (event) => events.push(event),
    callModel: async (api, request) => {
      calls.push({ api: api.id, request })
      if (api.id === 'api-arch') throw new Error('暂时不可用')
      if (api.id === 'api-qa') return { text: '检查输入和失败恢复', ms: 12 }
      return { text: '按阶段执行并保留验证证据', ms: 18 }
    },
  })

  assert.deepEqual(calls.map(({ api }) => api).sort(), ['api-arch', 'api-chair', 'api-qa'])
  assert.deepEqual(result.messages.map(({ memberId, error }) => [memberId, Boolean(error)]), [
    ['arch', true],
    ['qa', false],
  ])
  assert.equal(result.summary, '按阶段执行并保留验证证据')
  assert.equal(result.summaryName, '主持人')
  assert.ok(events.some((event) => event.t === 'member-error' && event.memberId === 'arch'))
  assert.ok(events.some((event) => event.t === 'summary' && event.text === result.summary))
  assert.match(calls.find(({ api }) => api === 'api-chair').request.messages[0].content, /【测试评审】/)
})
