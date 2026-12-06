import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.join(root, "lib/client.js");

export async function buildClient({ writeOutput = true } = {}) {
  const result = await build({
    absWorkingDir: root,
    entryPoints: ["client-src/entry.js"],
    bundle: true,
    write: false,
    platform: "browser",
    format: "cjs",
    target: "es2022",
    external: ["react"],
    loader: { ".css": "text" },
    legalComments: "none",
    sourcemap: false,
  });
  const bundle = result.outputFiles[0].text;
  const indentedBundle = bundle
    .split("\n")
    .map((line) => (line ? "    " + line : line))
    .join("\n");
  const output = [
    "window.__ModuleLoader__.load({",
    `  id: 'local-skill-bench',`,
    "  factory(require) {",
    "    const module = { exports: {} }",
    "    const exports = module.exports",
    indentedBundle,
    `    return module.exports.createPlugin(require('react'))`,
    "  },",
    "})",
    "",
  ].join("\n");

  if (writeOutput) {
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, output);
  }
  return output;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (process.argv.includes("--check")) {
    const expected = await buildClient({ writeOutput: false });
    let actual;
    try {
      actual = await readFile(outputPath, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (actual !== expected) {
      console.error("lib/client.js is stale. Run npm run build.");
      process.exitCode = 1;
    } else {
      console.log("lib/client.js matches client-src.");
    }
  } else {
    await buildClient();
    console.log("Built lib/client.js from client-src.");
  }
}
