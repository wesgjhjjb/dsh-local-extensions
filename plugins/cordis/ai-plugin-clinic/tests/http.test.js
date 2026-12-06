import test from 'node:test';
import assert from 'node:assert/strict';
import { readOperation } from '../http.js';
const request = (body, headers = { 'content-type': 'application/json' }) =>
  new Request('http://localhost/api/ai-plugin-clinic', { method: 'POST', headers, body });
test('accepts bounded JSON and rejects cross-site form bodies and oversize requests', async () => {
  assert.deepEqual(await readOperation(request('{"action":"status"}')), { action: 'status' });
  await assert.rejects(
    () => readOperation(request('{"action":"issues","surprise":true}')),
    /不支持的参数/,
  );
  await assert.rejects(() => readOperation(request('{"action":"issue"}')), /issueId/);
  await assert.rejects(
    () => readOperation(request('action=start', { 'content-type': 'text/plain' })),
    /application\/json/,
  );
  await assert.rejects(
    () =>
      readOperation(request(JSON.stringify({ action: 'diagnose', symptom: 'x'.repeat(17000) }))),
    /16 KiB/,
  );
  await assert.rejects(() => readOperation(request('[]')), /对象/);
  await assert.rejects(
    () => readOperation(new Request('http://localhost/api/ai-plugin-clinic')),
    /POST/,
  );
});
