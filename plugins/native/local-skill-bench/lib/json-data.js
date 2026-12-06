const MAX_JSON_DEPTH = 64;

export function serializeJsonData(value) {
  const active = new WeakSet();
  const stack = [{ value, depth: 0, exit: false }];

  while (stack.length) {
    const current = stack.pop();
    const item = current.value;
    if (current.exit) {
      active.delete(item);
      continue;
    }

    if (item === null || typeof item === "string" || typeof item === "boolean")
      continue;
    if (typeof item === "number") {
      if (!Number.isFinite(item) || Object.is(item, -0)) {
        throw new TypeError("JSON numbers must be finite and round-trip safe");
      }
      continue;
    }
    if (typeof item !== "object")
      throw new TypeError("Plan values must be JSON-safe");
    if (current.depth > MAX_JSON_DEPTH)
      throw new RangeError("JSON data exceeds maximum depth");
    if (active.has(item))
      throw new TypeError("Plan values must not contain cycles");

    if (Array.isArray(item)) {
      if (Object.getPrototypeOf(item) !== Array.prototype) {
        throw new TypeError(
          "Plan arrays must use the standard Array prototype",
        );
      }
      const keys = Reflect.ownKeys(item);
      if (keys.length !== item.length + 1 || !keys.includes("length")) {
        throw new TypeError(
          "Plan arrays must not have extra properties or symbols",
        );
      }
      active.add(item);
      stack.push({ value: item, depth: current.depth, exit: true });
      for (let index = item.length - 1; index >= 0; index -= 1) {
        const descriptor = Object.getOwnPropertyDescriptor(item, String(index));
        if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
          throw new TypeError(
            "Plan arrays must not contain holes or accessors",
          );
        }
        stack.push({
          value: descriptor.value,
          depth: current.depth + 1,
          exit: false,
        });
      }
      continue;
    }

    const prototype = Object.getPrototypeOf(item);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError("Plan objects must be plain JSON objects");
    }
    const keys = Reflect.ownKeys(item);
    active.add(item);
    stack.push({ value: item, depth: current.depth, exit: true });
    for (let index = keys.length - 1; index >= 0; index -= 1) {
      const key = keys[index];
      if (typeof key !== "string")
        throw new TypeError("Plan objects must not contain symbol keys");
      const descriptor = Object.getOwnPropertyDescriptor(item, key);
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
        throw new TypeError(
          "Plan objects must contain enumerable data properties only",
        );
      }
      stack.push({
        value: descriptor.value,
        depth: current.depth + 1,
        exit: false,
      });
    }
  }

  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch (error) {
    throw new TypeError("Plan values must be JSON-safe", { cause: error });
  }
  if (typeof serialized !== "string")
    throw new TypeError("Plan values must be JSON-safe");
  return serialized;
}
