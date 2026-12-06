// Bounded JSON reader for the desktop (Web UI) face. Mirrors the pattern used by
// other local plugins: reject anything that is not a small JSON object.
export const fail = (message) =>
  Object.assign(new Error(message), { expose: true });

export async function readOperation(request) {
  if (request.method !== "POST") throw fail("仅支持 POST");
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    throw fail("需要 application/json");
  const reader = request.body?.getReader();
  if (!reader) throw fail("缺少操作参数");
  const parts = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16384) {
        await reader.cancel();
        throw fail("操作参数超过 16 KiB");
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  let args;
  try {
    args = JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    throw fail("参数不是有效 JSON");
  }
  if (!args || typeof args !== "object" || Array.isArray(args))
    throw fail("参数必须为对象");
  return args;
}
