import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPackageFiles } from '../scripts/check-package.mjs';

test('requires every root runtime module imported by the Cordis entry point', () => {
  const files = new Set([
    'package.json',
    'index.js',
    'clinic.js',
    'host-sources.js',
    'privacy.js',
    'http.js',
    'operations.js',
    'presentation.js',
    'client.js',
    'cordis.patch.yml',
    'locale/en.json',
    'locale/zh.json',
    'icon.svg',
    'README.md',
    'GLOSSARY.md',
    'docs/architecture.md',
    'LICENSE',
    'runtime/visual/index.js',
    'runtime/visual/clinic.js',
    'runtime/visual/host-sources.js',
    'runtime/visual/privacy.js',
    'runtime/visual/http.js',
    'runtime/visual/operations.js',
    'runtime/visual/presentation.js',
    'runtime/visual/scanner/index.js',
    'scanner/index.js',
  ]);

  const complete = checkPackageFiles(files);
  assert.deepEqual(complete.missing, []);

  files.delete('clinic.js');
  const incomplete = checkPackageFiles(files);
  assert.ok(incomplete.missing.includes('clinic.js'));
});
