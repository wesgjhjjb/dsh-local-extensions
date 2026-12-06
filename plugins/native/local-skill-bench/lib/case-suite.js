import { open } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { serializeJsonData } from "./json-data.js";

const MAX_BYTES = 256 * 1024;
const MIN_CASES = 1;
const MAX_CASES = 20;

export async function readCaseSuite(filePath) {
  const file = await open(
    path.resolve(filePath),
    constants.O_RDONLY | constants.O_NOFOLLOW,
  );
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > MAX_BYTES)
      throw new Error("用例文件须为不超过256KB的普通JSON文件");
    const bytes = Buffer.alloc(MAX_BYTES + 1);
    let length = 0;
    while (length < bytes.length) {
      const result = await file.read(
        bytes,
        length,
        bytes.length - length,
        null,
      );
      if (!result.bytesRead) break;
      length += result.bytesRead;
    }
    if (length > MAX_BYTES) throw new Error("用例文件超过256KB");
    const suite = JSON.parse(bytes.subarray(0, length).toString("utf8"));
    serializeJsonData(suite);
    return validateCaseSuite(suite);
  } finally {
    await file.close();
  }
}

function validateCaseSuite(suite) {
  if (!suite || typeof suite !== "object" || Array.isArray(suite))
    throw new Error("用例文件顶层必须为对象");
  if (
    !Array.isArray(suite.cases) ||
    suite.cases.length < MIN_CASES ||
    suite.cases.length > MAX_CASES
  ) {
    throw new Error("用例文件需要1至20题的cases数组");
  }
  if (suite.baseSystem !== undefined && typeof suite.baseSystem !== "string")
    throw new Error("基础提示必须为文本");
  if (suite.title !== undefined && typeof suite.title !== "string")
    throw new Error("用例集标题必须为文本");
  const identifiers = new Set();
  for (const item of suite.cases) {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("每道用例必须为对象");
    if (
      typeof item.id !== "string" ||
      !item.id.trim() ||
      identifiers.has(item.id)
    )
      throw new Error("用例 ID 必须非空且唯一");
    if (
      typeof item.instruction !== "string" ||
      typeof item.input !== "string" ||
      !Object.hasOwn(item, "expected")
    ) {
      throw new Error(
        "每道用例需要文本 instruction、文本 input 和 expected 值",
      );
    }
    identifiers.add(item.id);
  }
  return suite;
}
