import { execFileSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceRoots = ["lib", "bin", "client-src", "test"];
const files = ["build-client.mjs"];

async function collect(directory) {
  const entries = await readdir(path.join(root, directory), {
    withFileTypes: true,
  });
  for (const entry of entries) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(relative);
    else if (/\.m?js$/.test(entry.name)) files.push(relative);
  }
}

for (const directory of sourceRoots) await collect(directory);
for (const file of files.sort())
  execFileSync(process.execPath, ["--check", path.join(root, file)], {
    stdio: "inherit",
  });
console.log("Syntax checked " + files.length + " JavaScript files.");
