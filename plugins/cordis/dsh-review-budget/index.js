import Schema from '@deepseek-ai/schemastery';

const DEFAULT_MAX_REQUESTS_PER_SESSION = 100;
const DEFAULT_MAX_TRACKED_SESSIONS = 512;
const PLUGIN_ID = '@local/dsh-review-budget';

export const name = 'review-budget';
export const inject = ['llm', 'commands', 'sessions'];
export const Config = Schema.object({
  maxRequestsPerSession: Schema.natural().min(1).max(10000).default(DEFAULT_MAX_REQUESTS_PER_SESSION),
  maxTrackedSessions: Schema.natural().min(1).max(10000).default(DEFAULT_MAX_TRACKED_SESSIONS),
});

function positiveInteger(value, fallback, name, maximum) {
  const resolved = value ?? fallback;
  if (!Number.isSafeInteger(resolved) || resolved < 1 || resolved > maximum) {
    throw new Error(name + ' must be an integer from 1 to ' + maximum);
  }
  return resolved;
}

function emptyState() {
  return {
    admittedRequests: 0,
    blockedRequests: 0,
    usageReportedRequests: 0,
    usageUnknownRequests: 0,
    usage: {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      reasoningTokens: 0,
      accountedTokens: 0,
      providerTotalTokens: null,
    },
  };
}

function emptyUsage() {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    reasoningTokens: 0,
    accountedTokens: 0,
    providerTotalTokens: null,
  };
}

function completeUsage(usage) {
  return usage && Number.isFinite(usage.inputTokens) && usage.inputTokens >= 0
    && Number.isFinite(usage.outputTokens) && usage.outputTokens >= 0;
}

function addUsage(target, usage) {
  const inputTokens = usage.inputTokens;
  const outputTokens = usage.outputTokens;
  const cacheReadTokens = Number.isFinite(usage.cacheReadTokens) && usage.cacheReadTokens >= 0 ? usage.cacheReadTokens : 0;
  const cacheWriteTokens = Number.isFinite(usage.cacheWriteTokens) && usage.cacheWriteTokens >= 0 ? usage.cacheWriteTokens : 0;
  const reasoningTokens = Number.isFinite(usage.reasoningTokens) && usage.reasoningTokens >= 0 ? usage.reasoningTokens : 0;
  target.inputTokens += inputTokens;
  target.outputTokens += outputTokens;
  target.cacheReadTokens += cacheReadTokens;
  target.cacheWriteTokens += cacheWriteTokens;
  target.reasoningTokens += reasoningTokens;
  target.accountedTokens += inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens + reasoningTokens;
  if (Number.isFinite(usage.totalTokens) && usage.totalTokens >= 0) {
    target.providerTotalTokens = (target.providerTotalTokens ?? 0) + usage.totalTokens;
  }
}

function failureStream(code, message) {
  return (async function* () {
    yield { type: 'finish', reason: { kind: 'error', failure: { code, message } } };
  })();
}

function toReport(state, sessionId, maxRequestsPerSession, globalBlocks) {
  return {
    sessionId,
    maxRequestsPerSession,
    admittedRequests: state?.admittedRequests ?? 0,
    blockedRequests: state?.blockedRequests ?? 0,
    usageReportedRequests: state?.usageReportedRequests ?? 0,
    usageUnknownRequests: state?.usageUnknownRequests ?? 0,
    usage: state ? { ...state.usage } : emptyUsage(),
    globalBlocks: { ...globalBlocks },
    accounting: 'Reported provider usage only. This is not a monetary or token hard cap.',
  };
}

export function apply(ctx, config = {}) {
  const maxRequestsPerSession = positiveInteger(config.maxRequestsPerSession, DEFAULT_MAX_REQUESTS_PER_SESSION, 'maxRequestsPerSession', 10000);
  const maxTrackedSessions = positiveInteger(config.maxTrackedSessions, DEFAULT_MAX_TRACKED_SESSIONS, 'maxTrackedSessions', 10000);
  const sessions = new Map();
  const globalBlocks = { missingSessionId: 0, trackingCapacity: 0 };

  const existingState = (sessionId) => sessions.get(sessionId);
  const getOrCreateState = (sessionId) => {
    const existing = sessions.get(sessionId);
    if (existing) return existing;
    if (sessions.size >= maxTrackedSessions) return undefined;
    const created = emptyState();
    sessions.set(sessionId, created);
    return created;
  };

  ctx.effect(function* reviewBudgetLifecycle() {
    yield ctx.on('session/disposed', (session) => {
      sessions.delete(session.id);
    });
    yield ctx.on('llm/stream', (options, next) => {
      if (options?.purpose !== 'auto-review') return next();
      const sessionId = options.sessionId;
      if (typeof sessionId !== 'string' || sessionId.length === 0) {
        globalBlocks.missingSessionId += 1;
        return failureStream('REVIEW_BUDGET_SESSION_REQUIRED', 'Auto Review request is missing its sessionId and was blocked before provider dispatch.');
      }

      const state = getOrCreateState(sessionId);
      if (!state) {
        globalBlocks.trackingCapacity += 1;
        return failureStream('REVIEW_BUDGET_SESSION_CAPACITY', 'Review budget tracking is full. This Auto Review request was blocked before provider dispatch.');
      }
      if (state.admittedRequests >= maxRequestsPerSession) {
        state.blockedRequests += 1;
        return failureStream('REVIEW_BUDGET_REQUEST_LIMIT', 'Auto Review request limit reached for this session (' + maxRequestsPerSession + ').');
      }

      state.admittedRequests += 1;
      state.usageUnknownRequests += 1;
      const upstream = next();
      return (async function* () {
        let usageSeen = false;
        let completed = false;
        let drained = false;
        const requestUsage = emptyUsage();
        try {
          for await (const chunk of upstream) {
            if (chunk?.type === 'usage' && completeUsage(chunk.usage)) {
              usageSeen = true;
              addUsage(requestUsage, chunk.usage);
            }
            if (chunk?.type === 'finish' && chunk.reason?.kind !== 'error' && chunk.reason?.kind !== 'aborted') completed = true;
            yield chunk;
          }
          drained = true;
        } finally {
          if (drained && completed && usageSeen) {
            state.usageUnknownRequests -= 1;
            state.usageReportedRequests += 1;
            addUsage(state.usage, requestUsage);
          }
        }
      })();
    }, { global: true, prepend: true });

    yield ctx.commands.register({
      name: 'review-budget',
      description: 'Show Auto Review request-count and reported-usage diagnostics for this session',
      handler: ({ agent }) => {
        const sessionId = agent?.session?.id;
        if (typeof sessionId !== 'string' || !sessionId) return { kind: 'error', text: 'No active session ID is available.' };
        return {
          kind: 'success',
          text: JSON.stringify(toReport(existingState(sessionId), sessionId, maxRequestsPerSession, globalBlocks), null, 2),
        };
      },
    });
  }, PLUGIN_ID + ': lifecycle');
}

export const reviewBudgetDefaults = Object.freeze({
  maxRequestsPerSession: DEFAULT_MAX_REQUESTS_PER_SESSION,
  maxTrackedSessions: DEFAULT_MAX_TRACKED_SESSIONS,
});
