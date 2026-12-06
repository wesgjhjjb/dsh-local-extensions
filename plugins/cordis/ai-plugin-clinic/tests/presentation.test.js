import test from 'node:test';
import assert from 'node:assert/strict';
import { resultView, resultText } from '../presentation.js';
test('scan summary is a bounded user-facing card with honest partial coverage', () => {
  const result = {
    active: null,
    latest: { id: 'private-id', status: 'partial', objectCount: 348, issueCount: 0 },
  };
  const view = resultView({ action: 'status' }, result),
    text = resultText({ action: 'status' }, result);
  assert.equal(view.type, 'stack');
  assert.ok(text.includes('348'));
  assert.ok(text.includes('无法确认'));
  assert.ok(!text.includes('private-id'));
  assert.ok(!text.includes('objectCount'));
  assert.ok(JSON.stringify(view).length < 8000);
});
test('issue cards show impact and action instead of fingerprints and code', () => {
  const text = resultText(
    { action: 'issues' },
    {
      total: 1,
      items: [
        {
          title: '引用不存在',
          severity: 'maintenance',
          evidenceLevel: 'static',
          fingerprint: 'deadbeef',
          impact: '帮助资料打不开',
          suggestions: [{ action: '恢复缺失资料' }],
        },
      ],
    },
  );
  assert.ok(text.includes('帮助资料打不开'));
  assert.ok(text.includes('恢复缺失资料'));
  assert.ok(!text.includes('deadbeef'));
});
