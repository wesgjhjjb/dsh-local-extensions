window.__ModuleLoader__.load({
  id: '@local/session-guard',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const riskPolicy = Object.freeze({"stepThreshold":80,"contextPressureRatio":0.75});

    function assessSessionRisk(projections) {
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

    function prepareHandoffDraft(inputActions, prompt) {
      if (typeof inputActions?.captureInsertion !== 'function'
        || typeof inputActions?.insertText !== 'function') {
        return false;
      }

      const selection = inputActions.captureInsertion();
      return inputActions.insertText(prompt, selection);
    }

    const NS = 'sessionGuard';
    const en = {
      'risk.label': 'Long-session warning',
      'risk.long-session': 'This session has reached the long-session threshold. Prepare a handoff before continuing.',
      'risk.context-pressure': 'The latest prompt pressure has reached at least 75% of its reported context window.',
      'action.prepare-handoff': 'Prepare handoff',
      'action.inserted': 'Handoff request added to the draft. Review it before sending.',
      'action.not-inserted': 'The draft changed or is unavailable. Focus the composer and try again.',
      'guidance.compact': 'If /compact is enabled, it can summarize older history. This warning will not run it.',
      'handoff.prompt': 'Prepare a concise handoff for a fresh DSH session. Preserve the goal, verified facts, decisions, pending work, and relevant workspace paths. State uncertainties. Do not edit files. Return only the handoff so I can review it.'
    };
    const zh = {
      'risk.label': '长会话风险提醒',
      'risk.long-session': '此会话已达到长会话提醒阈值。继续前可先准备交接摘要。',
      'risk.context-pressure': '最近一次提示词压力已达到其报告上下文窗口的 75%。',
      'action.prepare-handoff': '准备交接',
      'action.inserted': '交接请求已插入草稿，请检查后再发送。',
      'action.not-inserted': '草稿已变化或当前不可用，请聚焦输入框后重试。',
      'guidance.compact': '若已启用 /compact，可用它归纳较早历史。本提醒不会自动执行。',
      'handoff.prompt': '请为新的 DSH 会话整理一份简明交接摘要，保留目标、已核实事实、决定、待办和相关工作区路径，并说明不确定之处。不要修改文件。只返回交接摘要，供我检查。'
    };

    function SessionGuard({ useProjection, inputActions, t }) {
      const sessionStats = useProjection('sessionStats');
      const contextPressure = useProjection('contextPressure');
      const risk = assessSessionRisk({ sessionStats, contextPressure });
      const [result, setResult] = React.useState('');

      if (risk.level === 'none') return null;

      const warning = risk.reasons.map((reason) => t(`risk.${reason}`)).join(' ');
      const prepareHandoff = () => {
        const inserted = prepareHandoffDraft(inputActions, t('handoff.prompt'));
        setResult(t(inserted ? 'action.inserted' : 'action.not-inserted'));
      };

      return h('section', {
        className: 'session-guard',
        'aria-label': t('risk.label'),
        style: {
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px 12px',
          border: '1px solid var(--dsw-alias-state-warn-primary)',
          borderRadius: 'var(--dsw-radius-md)',
          padding: '8px 12px',
          color: 'var(--dsw-alias-label-primary)',
          background: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent)',
        },
      }, [
        h('style', { key: 'styles' }, '.session-guard__button { cursor: pointer; } .session-guard__button:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; } .session-guard__button:disabled { opacity: .5; cursor: not-allowed; }'),
        h('div', { key: 'copy', style: { flex: '1 1 240px' } }, [
          h('strong', { key: 'label' }, t('risk.label')),
          h('p', { key: 'warning', role: 'status', 'aria-live': 'polite', style: { margin: '4px 0 0' } }, warning),
        ]),
        h('button', {
          key: 'handoff',
          className: 'session-guard__button',
          type: 'button',
          disabled: typeof inputActions?.insertText !== 'function',
          onPointerDown: (event) => event.preventDefault(),
          onClick: prepareHandoff,
          style: {
            minHeight: '36px',
            padding: '0 14px',
            border: '0',
            borderRadius: 'var(--dsw-radius-md)',
            color: 'var(--dsw-alias-label-primary-foreground)',
            background: 'var(--dsw-alias-button-primary-fill)',
          },
        }, t('action.prepare-handoff')),
        result ? h('p', { key: 'result', role: 'status', 'aria-live': 'polite', style: { flex: '1 1 100%', margin: 0 } }, result) : null,
        h('p', { key: 'guidance', style: { flex: '1 1 100%', margin: 0 } }, t('guidance.compact')),
      ]);
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'session-guard: dictionaries');
      const t = ctx.locale.bind(NS);
      ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
        name: 'conversation.input.dock',
        id: 'session-guard',
        order: 20,
        locale: NS,
      }, (props) => h(SessionGuard, { ...props, t })));
    }

    return {
      inject: ['slots', 'locale'],
      apply,
    };
  },
});
