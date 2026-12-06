export const TIMEOUT_FIELD = 'streamIdleTimeoutMs';
export const MIN_TIMEOUT_MS = 0;
export const MAX_TIMEOUT_MS = 2_147_483_647;

function valueAtPath(root, path) {
  let value = root;
  for (const key of path) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

export function readTimeoutConfig(namespace, routeKey, routePath) {
  if (!Array.isArray(routePath) || routePath.length < 2 || routePath[0] !== 'providers' || routePath.at(-1) !== routeKey) {
    throw new Error('Invalid provider route path');
  }
  const fieldPath = [...routePath, TIMEOUT_FIELD];
  const valueMs = valueAtPath(namespace?.value, fieldPath);
  const userMs = valueAtPath(namespace?.user, fieldPath);
  const baseMs = valueAtPath(namespace?.base, fieldPath);

  return {
    valueMs: typeof valueMs === 'number' && Number.isFinite(valueMs) && valueMs > 0 ? valueMs : undefined,
    userOverride: typeof userMs === 'number' && Number.isFinite(userMs) && userMs > 0,
    baseMs: typeof baseMs === 'number' && Number.isFinite(baseMs) && baseMs > 0 ? baseMs : undefined,
  };
}

export function buildTimeoutMutation(snapshot, ownerNamespace, routeKey, routePath, rawValue) {
  if (ownerNamespace !== 'llm-pi-ai') throw new Error('Unsupported settings namespace');
  if (!snapshot || snapshot.status !== 'ready' || snapshot.writable !== true) {
    throw new Error('Settings are unavailable or read-only');
  }
  if (snapshot.revision === undefined || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0) {
    throw new Error('Settings revision is unavailable');
  }
  if (typeof routeKey !== 'string' || !routeKey || routeKey === '__proto__' || routeKey === 'constructor' || !Array.isArray(routePath) || routePath.length < 2 || routePath[0] !== 'providers' || routePath.at(-1) !== routeKey || routePath.some((key) => typeof key !== 'string' || !key || key === '__proto__' || key === 'constructor')) {
    throw new Error('Invalid provider route path');
  }

  const path = [...routePath, TIMEOUT_FIELD];
  if (rawValue === null) {
    return {
      expectedRevision: snapshot.revision,
      ops: [{ op: 'unset', path }],
    };
  }

  const value = typeof rawValue === 'string' && rawValue.trim() !== '' ? Number(rawValue) : rawValue;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > MAX_TIMEOUT_MS) {
    throw new Error(`Timeout must be a positive finite number no greater than ${MAX_TIMEOUT_MS} ms`);
  }

  return {
    expectedRevision: snapshot.revision,
    ops: [{ op: 'set', path, value }],
  };
}
