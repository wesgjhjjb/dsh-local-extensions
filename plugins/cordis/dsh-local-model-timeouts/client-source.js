import React from 'react';
import { buildTimeoutMutation, readTimeoutConfig, MAX_TIMEOUT_MS } from './timeout-config.js';

const NS = 'localModelTimeouts';
const h = React.createElement;
const en = {
  title: 'Stream idle timeout',
  label: 'Maximum idle time between provider stream chunks (milliseconds)',
  inherited: 'Effective value',
  override: 'Saved route override',
  save: 'Save',
  reset: 'Restore inherited value',
  saving: 'Saving…',
  saved: 'Timeout saved.',
  cleared: 'The route now inherits its provider timeout.',
  unavailable: 'Provider settings are unavailable or read-only.',
  draft: 'Save this provider route before configuring its timeout.',
  help: 'This is a stream-idle limit, not a total request deadline. The provider, gateway, or local proxy can still end a request earlier.',
  invalid: 'Enter a positive timeout no greater than 2,147,483,647 ms.',
};
const zh = {
  title: '模型流式空闲超时',
  label: '流中相邻数据块的最长空闲时间（毫秒）',
  inherited: '当前生效值',
  override: '已保存的路由覆盖值',
  save: '保存',
  reset: '恢复继承值',
  saving: '正在保存…',
  saved: '超时设置已保存。',
  cleared: '该路由已恢复继承提供方设置。',
  unavailable: 'Provider 设置不可用或当前为只读。',
  draft: '请先保存这个 Provider 路由，再设置超时。',
  help: '这是流式空闲超时，不是整个请求的总时限。Provider、网关或本地代理仍可能先断开请求。',
  invalid: '请输入大于 0 且不超过 2,147,483,647 毫秒的超时值。',
};

function TimeoutCard({ provider, configured, form, t }) {
  const subscribe = React.useMemo(() => (listener) => form.subscribe(listener), [form]);
  const getSnapshot = React.useMemo(() => () => form.getSnapshot(), [form]);
  const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const routePath = provider.settingsPath;
  const settings = snapshot.status === 'ready'
    ? readTimeoutConfig(snapshot, provider.provider, routePath)
    : { valueMs: undefined, userOverride: false, baseMs: undefined };
  const [draft, setDraft] = React.useState(settings.userOverride ? String(settings.valueMs) : '');
  const [dirty, setDirty] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');
  const ready = configured && snapshot.status === 'ready' && snapshot.writable === true && provider.settingsNs === 'llm-pi-ai';

  React.useEffect(() => {
    setDirty(false);
    setDraft(settings.userOverride ? String(settings.valueMs) : '');
    setMessage('');
    setError('');
  }, [provider.provider]);

  React.useEffect(() => {
    if (!dirty) setDraft(settings.userOverride ? String(settings.valueMs) : '');
  }, [dirty, settings.userOverride, settings.valueMs]);

  const save = async () => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const change = buildTimeoutMutation(snapshot, provider.settingsNs, provider.provider, routePath, draft);
      if (!await form.mutate(change.ops, change.expectedRevision)) throw new Error(t('unavailable'));
      setDirty(false);
      setMessage(t('saved'));
    } catch (reason) {
      setError(reason && typeof reason.message === 'string' ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const change = buildTimeoutMutation(snapshot, provider.settingsNs, provider.provider, routePath, null);
      if (!await form.mutate(change.ops, change.expectedRevision)) throw new Error(t('unavailable'));
      setDraft('');
      setDirty(false);
      setMessage(t('cleared'));
    } catch (reason) {
      setError(reason && typeof reason.message === 'string' ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const sectionStyle = { display: 'grid', gap: 8, marginTop: 12, padding: 12, border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 10 };
  const inputStyle = { minHeight: 36, width: '100%', maxWidth: 240, padding: '0 10px', borderRadius: 8, color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-base)', border: '1px solid var(--dsw-alias-border-l2)' };
  const buttonStyle = { minHeight: 34, padding: '0 12px', borderRadius: 8, cursor: 'pointer' };

  return h('section', { 'aria-label': t('title'), style: sectionStyle },
    h('strong', null, t('title')),
    !ready ? h('p', { role: 'status', style: { margin: 0 } }, configured ? t('unavailable') : t('draft')) : h(React.Fragment, null,
      h('label', { style: { display: 'grid', gap: 5, maxWidth: 400 } },
        h('span', null, t('label')),
        h('input', {
          type: 'number',
          min: 0,
          max: MAX_TIMEOUT_MS,
          step: 'any',
          inputMode: 'numeric',
          value: draft,
          placeholder: String(settings.valueMs ?? settings.baseMs ?? 300000),
          disabled: busy,
          onChange: (event) => { setDraft(event.currentTarget.value); setDirty(true); setMessage(''); setError(''); },
          style: inputStyle,
        }),
      ),
      h('p', { style: { margin: 0, color: 'var(--dsw-alias-label-secondary)' } }, t('help')),
      h('p', { style: { margin: 0 } }, t('inherited') + ': ' + (settings.baseMs ?? 300000) + ' ms' + (settings.userOverride ? ' · ' + t('override') + ': ' + settings.valueMs + ' ms' : '')),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
        h('button', { type: 'button', disabled: busy, onClick: save, style: buttonStyle }, busy ? t('saving') : t('save')),
        h('button', { type: 'button', disabled: busy || !settings.userOverride, onClick: reset, style: buttonStyle }, t('reset')),
      ),
      message ? h('p', { role: 'status', 'aria-live': 'polite', style: { margin: 0 } }, message) : null,
      error ? h('p', { role: 'alert', 'aria-live': 'assertive', style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' } }, error) : null,
      h('p', { style: { margin: 0, color: 'var(--dsw-alias-label-secondary)' } }, t('invalid')),
    ),
  );
}

export default {
  inject: ['slots', 'locale', 'configForms'],
  apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'local-model-timeouts: dictionaries');
    const t = ctx.locale.bind(NS);
    const form = ctx.configForms.get('llm-pi-ai');
    ctx.slots.inject('settings.models.provider-card', () => ctx.slots.register(
      { name: 'settings.models.provider-card', key: 'llm-pi-ai' },
      (owner) => h(TimeoutCard, { ...owner, form, t, key: owner.provider.provider }),
    ));
  },
};
