import { validateOperation } from './operations.js';

export async function readOperation(request) {
  if (request.method !== 'POST') throw Error('仅支持 POST');
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? ''))
    throw Error('需要 application/json');
  const reader = request.body?.getReader();
  if (!reader) throw Error('缺少操作参数');
  const parts = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16384) {
        await reader.cancel();
        throw Error('操作参数超过 16 KiB');
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const args = JSON.parse(Buffer.concat(parts).toString('utf8'));
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw Error('参数必须为对象');
  return validateOperation(args);
}
