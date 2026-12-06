import test from 'node:test';
import assert from 'node:assert/strict';
import { assessSessionRisk } from '../risk.js';

const quiet = {
  sessionStats: { steps: 79, turns: 20 },
  contextPressure: { pressureTokens: 749, contextWindow: 1000 },
};

test('does not warn below both configured thresholds', () => {
  assert.deepEqual(assessSessionRisk(quiet), { level: 'none', reasons: [] });
});

test('warns when whole-log completed steps reach the threshold', () => {
  assert.deepEqual(assessSessionRisk({ ...quiet, sessionStats: { steps: 80, turns: 21 } }), {
    level: 'warning',
    reasons: ['long-session'],
  });
});

test('warns when known context pressure reaches the threshold', () => {
  assert.deepEqual(assessSessionRisk({ ...quiet, contextPressure: { pressureTokens: 750, contextWindow: 1000 } }), {
    level: 'warning',
    reasons: ['context-pressure'],
  });
});

test('reports both reasons once when both thresholds are reached', () => {
  assert.deepEqual(assessSessionRisk({
    sessionStats: { steps: 80, turns: 21 },
    contextPressure: { pressureTokens: 900, contextWindow: 1000 },
  }), { level: 'warning', reasons: ['long-session', 'context-pressure'] });
});

test('unknown or invalid measurements do not become zero-based risk', () => {
  assert.deepEqual(assessSessionRisk({}), { level: 'none', reasons: [] });
  assert.deepEqual(assessSessionRisk({
    sessionStats: { steps: Number.NaN },
    contextPressure: { pressureTokens: 500, contextWindow: 0 },
  }), { level: 'none', reasons: [] });
});
