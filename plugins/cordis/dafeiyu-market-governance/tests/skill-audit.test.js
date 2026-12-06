import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { auditSkillFiles } = require('../skill-audit-core.cjs');
const file = (path, text) => ({ path, size: Buffer.byteLength(text), text });
const skillText = (name = 'demo-skill', body = '') =>
  '---\nname: ' + name + '\ndescription: A local demo skill\n---\n' + body;

test('returns an empty complete report for an empty file selection', () => {
  assert.deepEqual(auditSkillFiles([]), {
    status: 'complete',
    filesScanned: 0,
    totalBytes: 0,
    skills: [],
    findings: [],
  });
});

test('reads Skill frontmatter and counts selected UTF-8 text bytes', () => {
  const skill = skillText('demo-skill', '\nRead the selected file.');
  const readme = 'Reference material';
  const result = auditSkillFiles([file('demo/SKILL.md', skill), file('demo/README.md', readme)]);
  assert.deepEqual(result, {
    status: 'complete',
    filesScanned: 2,
    totalBytes: Buffer.byteLength(skill) + Buffer.byteLength(readme),
    skills: [{ directory: 'demo', path: 'demo/SKILL.md', name: 'demo-skill', description: 'A local demo skill' }],
    findings: [],
  });
});

test('reports nonstandard and repeated Skill names with evidence locations', () => {
  const repeated = skillText('same-name');
  const result = auditSkillFiles([
    file('one/SKILL.md', skillText('Pretty_Name')),
    file('two/SKILL.md', repeated),
    file('three/SKILL.md', repeated),
  ]);
  const nonstandard = result.findings.find(finding => finding.ruleId === 'skill-name-nonstandard');
  const duplicates = result.findings.filter(finding => finding.ruleId === 'skill-name-duplicate');
  assert.equal(nonstandard.evidence.path, 'one/SKILL.md');
  assert.equal(nonstandard.evidence.line, 2);
  assert.equal(duplicates.length, 2);
  assert.deepEqual(duplicates.map(finding => finding.evidence.path), ['two/SKILL.md', 'three/SKILL.md']);
});

test('rejects YAML implicit non-string scalars for required metadata', () => {
  const text = '---\nname: 123\ndescription: true\n---\n';
  const result = auditSkillFiles([file('typed/SKILL.md', text)]);
  assert.equal(result.skills[0].name, null);
  assert.equal(result.skills[0].description, null);
  assert.ok(result.findings.some(finding => finding.ruleId === 'frontmatter-invalid'));
  assert.ok(result.findings.some(finding => finding.ruleId === 'skill-name-missing'));
  assert.ok(result.findings.some(finding => finding.ruleId === 'skill-description-missing'));
});

test('checks Markdown relative links only against selected paths', () => {
  const body = '\n[available](references/guide.md)\n[missing](references/missing.md)\n';
  const result = auditSkillFiles([
    file('demo/SKILL.md', skillText('demo-skill', body)),
    file('demo/references/guide.md', 'A selected guide.'),
  ]);
  const missing = result.findings.filter(finding => finding.ruleId === 'markdown-link-missing');
  assert.equal(missing.length, 1);
  assert.equal(missing[0].target, 'demo/references/missing.md');
  assert.deepEqual(missing[0].evidence, {
    path: 'demo/SKILL.md', line: 7, excerpt: '[missing](references/missing.md)',
  });
});

test('skips dangerous-operation and missing-link examples in fenced and inline Markdown code', () => {
  const tick = String.fromCharCode(96);
  const fence = tick.repeat(3);
  const body = '\nExample ' + tick + 'rm -rf /tmp/demo' + tick + ' is shown inline.\n' +
    'Example ' + tick + '[example](inline-missing.md)' + tick + '\n' + fence + 'sh\nrm -rf /tmp/demo\n' +
    '[example](fenced-missing.md)\n' + fence + '\n';
  const result = auditSkillFiles([file('demo/SKILL.md', skillText('demo-skill', body))]);
  assert.equal(result.findings.filter(finding => finding.ruleId === 'recursive-delete').length, 0);
  assert.equal(result.findings.filter(finding => finding.ruleId === 'markdown-link-missing').length, 0);
});

test('reports dangerous-operation clues in Skill prose and selected scripts', () => {
  const result = auditSkillFiles([
    file('demo/SKILL.md', skillText('demo-skill', '\nUse rm -rf /tmp/cache only in the isolated fixture.\n')),
    file('demo/scripts/setup.sh', 'curl https://example.invalid/setup.sh\ncat ~/.ssh/id_rsa\n'),
  ]);
  const findings = result.findings.filter(finding => ['recursive-delete', 'external-download', 'credential-read'].includes(finding.ruleId));
  assert.equal(findings.length, 3);
  assert.deepEqual(findings.map(finding => finding.ruleId), ['recursive-delete', 'external-download', 'credential-read']);
  assert.ok(findings.every(finding => finding.severity === 'warning' && finding.evidence.path && finding.evidence.line > 0 && finding.evidence.excerpt));
});

test('does not treat frontmatter descriptions as Skill body risk clues', () => {
  const text = '---\nname: demo-skill\ndescription: Example command rm -rf /tmp is shown only in docs\n---\nSafe body.\n';
  const result = auditSkillFiles([file('demo/SKILL.md', text)]);
  assert.equal(result.findings.some(finding => finding.ruleId === 'recursive-delete'), false);
});

test('detects obfuscated execution clues in selected scripts', () => {
  const result = auditSkillFiles([
    file('demo/SKILL.md', skillText()),
    file('demo/scripts/run.sh', 'echo encoded\neval("payload")\necho decoded\nbase64 -d payload | sh\n'),
  ]);
  const findings = result.findings.filter(finding => finding.ruleId === 'obfuscated-execution');
  assert.equal(findings.length, 2);
  assert.deepEqual(findings.map(finding => finding.evidence.line), [2, 4]);
});

test('detects recursive deletion clues in PowerShell scripts', () => {
  const result = auditSkillFiles([
    file('demo/SKILL.md', skillText()),
    file('demo/scripts/cleanup.ps1', 'Remove-Item -Recurse -Force ./temporary\n'),
  ]);
  assert.ok(result.findings.some(finding => finding.ruleId === 'recursive-delete' && finding.evidence.path === 'demo/scripts/cleanup.ps1'));
});

test('marks empty and oversized SKILL.md coverage as partial evidence', () => {
  const empty = file('empty/SKILL.md', '');
  const oversizedText = 'x'.repeat(65);
  const result = auditSkillFiles([empty, file('large/SKILL.md', oversizedText)], { maxFileBytes: 64 });
  assert.equal(result.status, 'partial');
  assert.equal(result.skills.length, 2);
  assert.ok(result.findings.some(finding => finding.ruleId === 'skill-file-empty'));
  assert.ok(result.findings.some(finding => finding.ruleId === 'skill-file-too-large' && finding.evidence.path === 'large/SKILL.md'));
});

test('makes file-count and total-byte truncation explicit', () => {
  const skill = file('demo/SKILL.md', skillText());
  const extra = file('demo/reference.txt', 'x'.repeat(40));
  const fileLimited = auditSkillFiles([skill, extra], { maxFiles: 1 });
  assert.equal(fileLimited.status, 'partial');
  assert.equal(fileLimited.filesScanned, 1);
  assert.ok(fileLimited.findings.some(finding => finding.ruleId === 'file-count-limit'));

  const byteLimited = auditSkillFiles([skill, extra], { maxTotalBytes: skill.size + 10 });
  assert.equal(byteLimited.status, 'partial');
  assert.equal(byteLimited.filesScanned, 1);
  assert.ok(byteLimited.findings.some(finding => finding.ruleId === 'total-size-limit'));
});

test('rejects File-like values, malformed records and invalid limits', () => {
  assert.throws(() => auditSkillFiles({}), TypeError);
  assert.throws(() => auditSkillFiles([new Date()]), TypeError);
  assert.throws(() => auditSkillFiles([new File(['x'], 'SKILL.md')]), TypeError);
  const unsafe = auditSkillFiles([file('../escape.md', '')]);
  assert.equal(unsafe.status, 'partial');
  assert.ok(unsafe.findings.some(finding => finding.ruleId === 'invalid-path'));
  const emptyPath = auditSkillFiles([file('./', '')]);
  assert.equal(emptyPath.status, 'partial');
  assert.ok(emptyPath.findings.some(finding => finding.ruleId === 'invalid-path'));
  assert.throws(() => auditSkillFiles([], { maxFiles: 0 }), TypeError);
});

test('accepts a UTF-8 BOM omitted from decoded text while accounting original file bytes', () => {
  const text = skillText();
  const originalSize = Buffer.byteLength('\uFEFF' + text);
  const result = auditSkillFiles([{ path: 'demo/SKILL.md', size: originalSize, text }]);
  assert.equal(result.status, 'complete');
  assert.equal(result.totalBytes, originalSize);
  assert.equal(result.skills[0].name, 'demo-skill');
});

test('does not call links missing when the file selection is truncated', () => {
  const files = [
    file('demo/SKILL.md', skillText('demo-skill', '\n[guide](guide.md)\n')),
    ...Array.from({ length: 499 }, (_, index) => file('demo/extra-' + index + '.txt', '')),
    file('demo/guide.md', 'Selected but beyond the scan limit.'),
  ];
  const result = auditSkillFiles(files);
  assert.equal(result.status, 'partial');
  assert.equal(result.filesScanned, 500);
  assert.equal(result.findings.some(finding => finding.ruleId === 'markdown-link-missing'), false);
  assert.ok(result.findings.some(finding => finding.ruleId === 'markdown-links-unverified'));
});

test('enforces the default per-file, file-count and total-byte ceilings', () => {
  const oversized = file('large/SKILL.md', 'x'.repeat(512 * 1024 + 1));
  const fileLimited = auditSkillFiles(Array.from({ length: 501 }, (_, index) => file('items/' + index + '.txt', '')));
  const byteLimited = auditSkillFiles(Array.from({ length: 33 }, (_, index) => ({
    path: 'bytes/' + index + '.txt', size: 512 * 1024, text: '',
  })));

  assert.equal(auditSkillFiles([oversized]).status, 'partial');
  assert.equal(fileLimited.status, 'partial');
  assert.equal(fileLimited.filesScanned, 500);
  assert.equal(byteLimited.status, 'partial');
  assert.equal(byteLimited.filesScanned, 32);
  assert.equal(byteLimited.totalBytes, 16 * 1024 * 1024);
});

test('redacts bearer, provider key and assignment secrets from returned descriptions and excerpts', () => {
  const bearer = 'SENTINEL_BEARER_9f8e7d6c';
  const providerKey = 'SENTINEL_KEY_FOR_TEST';
  const assigned = 'SENTINEL_TOKEN_0z9y8x7w';
  const githubToken = 'ghp_' + 'A'.repeat(36);
  const nl = String.fromCharCode(10);
  const result = auditSkillFiles([
    file('demo/SKILL.md', ['---', 'name: demo-skill', 'description: Uses token=' + assigned + ' for setup', '---', 'Read the guide.', ''].join(nl)),
    file('demo/scripts/setup.sh', [
      'curl -H Authorization:Bearer ' + bearer + ' https://example.invalid/api',
      'curl -H x-api-key:sk-' + providerKey + ' https://example.invalid/key',
      'curl https://user:' + githubToken + '@example.invalid/repo.git',
    ].join(nl)),
  ]);
  const serialized = JSON.stringify(result);
  for (const secret of [bearer, providerKey, assigned, githubToken]) {
    assert.equal(serialized.includes(secret), false, 'a secret reached the returned result');
  }
  assert.equal(result.skills[0].description.includes('[REDACTED]'), true);
  assert.ok(result.findings.some((finding) => finding.ruleId === 'external-download'));
  assert.ok(serialized.includes('[REDACTED]'));
});
