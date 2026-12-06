export const riskPolicy = Object.freeze({
  stepThreshold: 80,
  contextPressureRatio: 0.75,
});

export function assessSessionRisk(projections) {
  const reasons = [];
  const steps = projections?.sessionStats?.steps;
  const pressureTokens = projections?.contextPressure?.pressureTokens;
  const contextWindow = projections?.contextPressure?.contextWindow;

  if (Number.isSafeInteger(steps) && steps >= riskPolicy.stepThreshold) {
    reasons.push('long-session');
  }

  if (Number.isFinite(pressureTokens)
    && pressureTokens >= 0
    && Number.isFinite(contextWindow)
    && contextWindow > 0
    && pressureTokens / contextWindow >= riskPolicy.contextPressureRatio) {
    reasons.push('context-pressure');
  }

  return {
    level: reasons.length > 0 ? 'warning' : 'none',
    reasons,
  };
}
