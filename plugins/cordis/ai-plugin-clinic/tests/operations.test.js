import test from 'node:test';
import assert from 'node:assert/strict';
import { operationSchema, validateOperation } from '../operations.js';

test('publishes the canonical operation schema for strict object input', () => {
  assert.equal(operationSchema.type, 'object');
  assert.equal(operationSchema.additionalProperties, false);
  assert.ok(operationSchema.properties.action.enum.includes('capabilities'));
});

test('keeps the published schema within the Host JSON Schema subset', () => {
  const supportedKeywords = new Set([
    'type',
    'oneOf',
    'properties',
    'required',
    'additionalProperties',
    'items',
    'enum',
    'const',
    'description',
    'title',
    'default',
    'examples',
  ]);

  function visit(schema) {
    for (const [key, value] of Object.entries(schema)) {
      assert.ok(supportedKeywords.has(key), `unsupported schema keyword: ${key}`);
      if (key === 'properties') {
        for (const child of Object.values(value)) visit(child);
      }
      if (key === 'oneOf') value.forEach(visit);
      if (key === 'items') visit(value);
    }
  }

  visit(operationSchema);
});

test('accepts supported operations and returns the original object', () => {
  const operation = { action: 'issues', scanId: 'scan-01', offset: 0, limit: 30, severity: 'all' };
  assert.equal(validateOperation(operation), operation);
});

test('rejects invalid action fields, values and action-specific omissions', () => {
  const invalidOperations = [
    { action: 'unknown' },
    { action: 'status', surprise: true },
    { action: 'issues', offset: -1 },
    { action: 'issues', limit: 101 },
    { action: 'issues', offset: undefined },
    { action: 'issue', issueId: '../../secret' },
    { action: 'issues', severity: 'critical' },
    { action: 'issue' },
    { action: 'disposition', issueId: 'finding', state: 'unsupported' },
    { action: 'diagnose', symptom: '   ' },
    { action: 'diagnose', symptom: 'x'.repeat(3001) },
  ];

  for (const operation of invalidOperations) {
    assert.throws(() => validateOperation(operation), Error, JSON.stringify(operation));
  }
});

test('counts Unicode code points when enforcing text length limits', () => {
  const operation = { action: 'diagnose', symptom: '🧰'.repeat(1600) };
  assert.equal(validateOperation(operation), operation);
});

test('rejects non-object operation values', () => {
  for (const operation of [null, [], 'status', 1]) {
    assert.throws(() => validateOperation(operation), /对象/);
  }
});
