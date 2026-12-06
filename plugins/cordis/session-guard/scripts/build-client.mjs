import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { assessSessionRisk, riskPolicy } from '../risk.js';
import { prepareHandoffDraft } from '../handoff.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const template = await readFile(resolve(root, 'client.template.js'), 'utf8');
const marker = '    /* SESSION_GUARD_GENERATED_HELPERS */';

if (!template.includes(marker) || template.indexOf(marker) !== template.lastIndexOf(marker)) {
  throw new Error('client template must contain exactly one generated-helper marker');
}

const helpers = [
  'const riskPolicy = Object.freeze(' + JSON.stringify(riskPolicy) + ');',
  assessSessionRisk.toString(),
  prepareHandoffDraft.toString(),
].join('\n\n');
const output = template.replace(marker, helpers.split('\n').map((line) => line ? '    ' + line : '').join('\n'));
const outputPath = resolve(root, 'client.js');

if (process.argv.includes('--check')) {
  const actual = await readFile(outputPath, 'utf8');
  if (actual !== output) throw new Error('client.js is stale. Run npm run build.');
  console.log('client.js matches its template and tested helper sources');
} else {
  await writeFile(outputPath, output);
  console.log('Built client.js from the template and tested helper sources');
}
