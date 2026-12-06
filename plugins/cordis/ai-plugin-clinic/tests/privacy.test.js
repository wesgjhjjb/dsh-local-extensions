import test from 'node:test';
import assert from 'node:assert/strict';
import { exportSafe, redactText } from '../privacy.js';
test('desktop and mobile report exports hide unregistered Windows and macOS paths', () => {
  const safe = JSON.stringify(
    exportSafe({
      coverage: { roots: [] },
      objects: [],
      issues: [],
      note: 'C:\\Users\\Alice\\private\\SKILL.md and /Users/alice/private/log.txt',
    }),
  );
  assert.ok(!safe.includes('Alice'));
  assert.ok(!safe.includes('/Users/alice'));
});
test('common credential representations are removed', () => {
  for (const value of [
    'Authorization: Bearer abc123secret',
    'api_key="test-secret-123"',
    'https://user:password@example.com',
    'https://example.com?token=my-secret',
  ])
    assert.ok(!redactText(value).includes('secret'));
});
