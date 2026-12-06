window.__ModuleLoader__.load({
  id: '@local/ai-plugin-clinic',
  factory(require) {
    const React = require('react'),
      h = React.createElement;
    const NS = 'aiPluginClinic',
      ID = 'ai-plugin-clinic';
    const zh = {
      title: 'AI 插件急诊室',
      intro: '本地只读清点 · 证据与建议 · 历史报告',
      scan: '一键全面扫描',
      stop: '停止',
      refresh: '刷新',
      overview: '总览',
      objects: '插件与 Skill',
      issues: '问题中心',
      diagnose: '故障诊断',
      repair: '试修与验收',
      history: '历史与恢复',
      empty: '尚无扫描，点「一键全面扫描」开始。',
      loading: '读取中…',
      failed: '操作失败',
      coverage: '覆盖范围',
      gaps: '缺口与未验证',
      skipped: '跳过与读取限制',
      search: '搜索名称、路径或证据',
      all: '全部',
      blocking: '阻塞',
      degraded: '降级',
      maintenance: '维护建议',
      info: '说明',
      static: '静态证据',
      risk: '待验证线索',
      open: '待处理',
      accepted: '接受建议',
      ignored: '忽略',
      expected: '预期行为',
      previous: '上一页',
      next: '下一页',
      evidence: '证据',
      suggestions: '建议与验收',
      impact: '影响',
      states: '对象状态',
      sources: '逻辑来源',
      fingerprint: '内容指纹',
      unknown: '未知',
      report: '扫描记录',
      exportMd: '导出 Markdown',
      exportJson: '导出 JSON',
      symptom: '描述期望结果、实际结果、复现步骤与最近改动',
      plan: '生成静态验证计划',
      limits:
        '当前仅进行只读静态分析，不运行被检包、联网或调用付费模型。动态复现、自动试修、应用与恢复尚未开放。',
      restoreLimit: '历史报告可查看与导出。本期没有修改受检对象，也没有可执行的一键回退。',
      privacy: '导出过滤常见凭据并替换本地路径，分享前请人工检查。',
      closeScan: '关闭面板不会取消扫描，可随时回来查看；点「停止」才能请求取消。',
      completed: '已完成',
      partial: '部分完成',
      cancelled: '已停止',
      running: '扫描中',
      cancelling: '正在停止',
      collecting: '清点来源',
      reading: '读取文本',
      analyzing: '分析规则',
      done: '扫描完成',
      show: '查看',
      count: '条',
      discovered: '对象',
      processed: '已处理',
      phase: '阶段',
      noMatches: '没有匹配条目',
      notRun: '未执行',
      configuration: '检查本地插件和 Skill；扫描不会修改受检对象。',
      true: '是',
      false: '否',
    };
    const en = {
      title: 'AI plugin clinic',
      intro: 'Local read-only inventory · evidence and recommendations · history',
      scan: 'Scan local sources',
      stop: 'Stop',
      refresh: 'Refresh',
      overview: 'Overview',
      objects: 'Plugins and skills',
      issues: 'Issues',
      diagnose: 'Diagnosis',
      repair: 'Trial and verification',
      history: 'History and recovery',
      empty: 'No scans yet. Start a local scan.',
      loading: 'Loading…',
      failed: 'Operation failed',
      coverage: 'Coverage',
      gaps: 'Gaps and unverified items',
      skipped: 'Skipped sources and limits',
      search: 'Search name, path or evidence',
      all: 'All',
      blocking: 'Blocking',
      degraded: 'Degraded',
      maintenance: 'Maintenance',
      info: 'Information',
      static: 'Static evidence',
      risk: 'Unverified lead',
      open: 'Open',
      accepted: 'Accept suggestion',
      ignored: 'Ignore',
      expected: 'Expected behavior',
      previous: 'Previous',
      next: 'Next',
      evidence: 'Evidence',
      suggestions: 'Suggestions and verification',
      impact: 'Impact',
      states: 'Object states',
      sources: 'Logical sources',
      fingerprint: 'Fingerprint',
      unknown: 'Unknown',
      report: 'Scan record',
      exportMd: 'Export Markdown',
      exportJson: 'Export JSON',
      symptom: 'Describe expected and actual results, reproduction steps and recent changes',
      plan: 'Create a static verification plan',
      limits:
        'Read-only static analysis. Scanned packages are never executed. No network or paid model calls. Dynamic reproduction, repair, apply and restore are unavailable.',
      restoreLimit:
        'View and export past reports. This release does not modify scanned objects and provides no automatic rollback.',
      privacy: 'Exports filter common credentials and alias local paths. Review before sharing.',
      closeScan: 'Closing this panel does not stop the scan. Use Stop to request cancellation.',
      completed: 'Completed',
      partial: 'Partially completed',
      cancelled: 'Stopped',
      running: 'Scanning',
      cancelling: 'Stopping',
      collecting: 'Discovering sources',
      reading: 'Reading text',
      analyzing: 'Analyzing rules',
      done: 'Finished',
      show: 'View',
      count: 'items',
      discovered: 'Objects',
      processed: 'Processed',
      phase: 'Stage',
      noMatches: 'No matching items',
      notRun: 'Not executed',
      configuration: 'Inspect local plugins and skills without modifying them.',
      true: 'Yes',
      false: 'No',
    };
    async function api(args, signal) {
      const response = await fetch('/api/ai-plugin-clinic', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(args),
        signal,
      });
      const data = await response.json();
      if (!data.ok) throw Error(data.error?.message ?? response.statusText);
      return data.value;
    }
    const css = `.apc{height:100%;overflow:auto;box-sizing:border-box;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:14px/1.6 system-ui,sans-serif}.apc-inner{max-width:1120px;margin:0 auto;padding:28px 32px 60px}.apc h1{font-size:24px;margin:0 0 4px}.apc h2{font-size:18px;margin:24px 0 10px}.apc h3{font-size:15px;margin:12px 0 6px}.apc p{margin:8px 0}.apc-muted{color:var(--dsw-alias-label-secondary)}.apc-controls,.apc-nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:16px 0}.apc button,.apc select,.apc input,.apc textarea{font:inherit;color:inherit;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px 12px;box-sizing:border-box}.apc button{cursor:pointer}.apc button:hover{background:var(--dsw-alias-interactive-bg-hover)}.apc button:disabled{opacity:.5;cursor:default}.apc button[aria-current=page],.apc-primary{background:var(--dsw-alias-bg-module-platform)!important;font-weight:600}.apc :focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:2px}.apc input{flex:1;min-width:180px}.apc textarea{width:100%;min-height:140px}.apc-nav{border-bottom:1px solid var(--dsw-alias-border-l2);padding-bottom:12px}.apc-row{padding:14px 0;border-bottom:1px solid var(--dsw-alias-border-l2);overflow-wrap:anywhere}.apc summary{cursor:pointer;font-weight:600}.apc small{font-size:12px}.apc pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--dsw-alias-bg-module-platform);padding:12px;border-radius:8px;font:12px/1.6 ui-monospace,monospace}.apc dl{display:grid;grid-template-columns:minmax(110px,180px) 1fr;gap:6px 16px}.apc dt{color:var(--dsw-alias-label-secondary)}.apc dd{margin:0;overflow-wrap:anywhere}.apc-status{padding:12px 0;border-bottom:1px solid var(--dsw-alias-border-l2)}.apc-error{border:1px solid var(--dsw-alias-border-l2);padding:12px;font-weight:600}.apc-badge{font-size:12px;padding:2px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;margin-left:6px}.apc-split{display:grid;grid-template-columns:1fr 1fr;gap:24px}@media(max-width:767px){.apc-inner{padding:20px 20px 44px}.apc h1{font-size:21px}.apc-split{grid-template-columns:1fr;gap:0}.apc dl{grid-template-columns:100px 1fr}.apc-controls>*{max-width:100%}}`;
    const text = v => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));
    function Icon() {
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: 20,
          height: 20,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          'aria-hidden': true,
        },
        h('rect', { x: 4, y: 5, width: 16, height: 16, rx: 4 }),
        h('path', { d: 'M9 5V3h6v2M12 9v8M8 13h8' }),
      );
    }
    function Panel({ t, view }) {
      const [tab, setTab] = React.useState('overview'),
        [status, setStatus] = React.useState(null),
        [history, setHistory] = React.useState([]),
        [scanId, setScanId] = React.useState(''),
        [report, setReport] = React.useState(null),
        [items, setItems] = React.useState([]),
        [total, setTotal] = React.useState(0),
        [offset, setOffset] = React.useState(0),
        [query, setQuery] = React.useState(''),
        [severity, setSeverity] = React.useState('all'),
        [level, setLevel] = React.useState('all'),
        [disposition, setDisposition] = React.useState('all'),
        [error, setError] = React.useState(''),
        [busy, setBusy] = React.useState(false),
        [revision, refresh] = React.useReducer(x => x + 1, 0),
        [symptom, setSymptom] = React.useState(''),
        [plan, setPlan] = React.useState(null);
      const mounted = React.useRef(true),
        tRef = React.useRef(t);
      tRef.current = t;
      React.useEffect(() => {
        mounted.current = true;
        return () => {
          mounted.current = false;
        };
      }, []);
      React.useEffect(() => {
        const controller = new AbortController();
        let timer;
        async function load() {
          try {
            const next = await api({ action: 'status' }, controller.signal);
            if (controller.signal.aborted) return;
            setStatus(next);
            if (next.active) timer = setTimeout(load, 1200);
            else {
              const list = await api({ action: 'history' }, controller.signal);
              if (!controller.signal.aborted) {
                setHistory(list.items);
                refresh();
              }
            }
          } catch (e) {
            if (!controller.signal.aborted) setError(e.message);
          }
        }
        load();
        return () => {
          controller.abort();
          clearTimeout(timer);
        };
      }, [revision < 0, busy]);
      const chosenId = scanId || status?.latest?.id;
      React.useEffect(() => {
        if (!chosenId) {
          setReport(null);
          return;
        }
        const c = new AbortController();
        api({ action: 'report', scanId: chosenId }, c.signal)
          .then(r => {
            if (!c.signal.aborted) setReport(r);
          })
          .catch(e => {
            if (!c.signal.aborted) setError(e.message);
          });
        return () => c.abort();
      }, [chosenId, revision]);
      React.useEffect(() => {
        if (!chosenId || !['objects', 'issues'].includes(tab)) {
          setItems([]);
          return;
        }
        const c = new AbortController();
        setBusy(false);
        api(
          {
            action: tab,
            scanId: chosenId,
            offset,
            limit: 30,
            query,
            severity,
            evidenceLevel: level,
            disposition,
          },
          c.signal,
        )
          .then(r => {
            if (!c.signal.aborted) {
              setItems(r.items);
              setTotal(r.total);
            }
          })
          .catch(e => {
            if (!c.signal.aborted) setError(e.message);
          });
        return () => c.abort();
      }, [chosenId, tab, offset, query, severity, level, disposition, revision]);
      async function run(args) {
        setBusy(true);
        setError('');
        try {
          const result = await api(args);
          if (mounted.current) refresh();
          return result;
        } catch (e) {
          if (mounted.current) setError(e.message);
          return null;
        } finally {
          if (mounted.current) setBusy(false);
        }
      }
      async function exportReport(format) {
        const result = await run({ action: 'export', scanId: chosenId, format });
        if (!result) return;
        const url = URL.createObjectURL(new Blob([result.text], { type: result.mime }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = result.filename;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      const btn = (label, fn, disabled = false, extra = {}) =>
        h(
          'button',
          { type: 'button', onClick: fn, disabled: disabled || busy, ...extra },
          t(label),
        );
      const labels = {
        disk: '本地文件',
        registered: '宿主已登记',
        enabled: '已启用',
        running: '正在运行',
        visible: '当前可见',
        loaded: '已读入',
        called: '已调用',
        path: '文件位置',
        root: '资料来源',
        scope: '生效范围',
        priority: '覆盖顺序',
        reason: '原因',
        kind: '类型',
        status: '检查状态',
        objectCount: '检查对象',
        issueCount: '发现事项',
        fingerprint: '内容校验标识',
        title: '可能原因',
        verification: '怎样确认',
        evidence: '判断依据',
        excerpt: '相关原文',
        line: '原文行号',
        hypotheses: '排查建议',
        observations: '已经发现',
        notExecuted: '尚未执行',
        limitations: '需要说明',
        symptom: '你描述的现象',
        name: '名称',
        physicalId: '实际来源',
        version: '版本',
        sources: '来源',
        progress: '检查进度',
      };
      const friendly = value =>
        value === true
          ? '是'
          : value === false
            ? '否'
            : value == null
              ? '暂时无法确认'
              : ({
                  unknown: '暂时无法确认',
                  present: '已找到',
                  read: '已检查',
                  failed: '读取失败',
                  absent: '未找到此可选来源',
                  static: '有文件证据',
                  risk: '需要进一步核实',
                  'static-plan': '只读排查建议',
                  skill: '技能',
                  plugin: '插件',
                  config: '设置文件',
                  user: '用户安装',
                  bundled: '内置来源',
                }[value] ?? String(value));
      const pre = value => {
        if (Array.isArray(value))
          return h(
            'div',
            null,
            ...value
              .slice(0, 50)
              .map((item, i) =>
                h(
                  'div',
                  { key: i, className: 'apc-row' },
                  typeof item === 'object' && item ? pre(item) : h('p', null, friendly(item)),
                ),
              ),
          );
        if (value && typeof value === 'object')
          return h(
            'dl',
            null,
            ...Object.entries(value)
              .filter(
                ([key]) =>
                  !['kind', 'fingerprint', 'id', 'physicalId', 'ruleVersion'].includes(key),
              )
              .flatMap(([key, item]) => [
                h('dt', { key: key + 'l' }, labels[key] ?? key),
                h('dd', { key: key + 'v' }, typeof item === 'object' ? pre(item) : friendly(item)),
              ]),
          );
        return h('p', null, friendly(value));
      };
      const details = (label, children) =>
        h('details', { className: 'apc-row' }, h('summary', null, t(label)), children);
      const pageControls = () =>
        h(
          'div',
          { className: 'apc-controls' },
          btn('previous', () => setOffset(Math.max(0, offset - 30)), offset === 0),
          h('span', null, `${total ? offset + 1 : 0}–${Math.min(total, offset + 30)} / ${total}`),
          btn('next', () => setOffset(offset + 30), offset + 30 >= total),
        );
      const select = (value, set, values, label) =>
        h(
          'select',
          {
            'aria-label': t(label),
            value,
            onChange: e => {
              set(e.target.value);
              setOffset(0);
            },
          },
          values.map(v => h('option', { key: v, value: v }, t(v))),
        );
      if (view === 'summary') return h('span', null, t('configuration'));
      let content;
      if (!report && !['repair', 'history'].includes(tab))
        content = h('p', { className: 'apc-muted' }, status?.active ? t('running') : t('empty'));
      else if (tab === 'overview')
        content = h(
          React.Fragment,
          null,
          h(
            'section',
            { className: 'apc-status' },
            h(
              'h2',
              null,
              report.issueCount
                ? `发现 ${report.issueCount} 项值得查看的事项`
                : '已检查范围内，暂未发现需要处理的问题',
            ),
            h('p', null, `本次检查了 ${report.objectCount} 个插件、技能和设置对象。`),
            h(
              'p',
              { className: 'apc-muted' },
              report.status === 'partial'
                ? '还有部分范围无法确认，不能据此认定所有插件功能均正常。'
                : '检查结果已保存，可随时回看。',
            ),
            h(
              'p',
              null,
              report.issueCount
                ? '建议下一步：进入「问题中心」，先看影响，再按建议处理。'
                : '建议下一步：如果使用时仍有异常，进入「故障诊断」描述具体现象。',
            ),
          ),
          details(
            'gaps',
            h(
              'div',
              null,
              ...(report.coverage?.gaps ?? []).map((x, i) => h('p', { key: i }, text(x))),
            ),
          ),
          details(
            'coverage',
            h(
              'div',
              null,
              ...(report.coverage?.roots ?? []).map((r, i) =>
                h(
                  'div',
                  { key: i, className: 'apc-row' },
                  h('strong', null, friendly(r.kind)),
                  h('p', null, `${friendly(r.status)} · ${r.objectCount ?? 0} 个对象`),
                  h('small', { className: 'apc-muted' }, r.path),
                  r.reason ? h('p', null, r.reason) : null,
                ),
              ),
            ),
          ),
          details('skipped', pre(report.coverage?.skipped ?? [])),
        );
      else if (tab === 'objects' || tab === 'issues')
        content = h(
          React.Fragment,
          null,
          h(
            'div',
            { className: 'apc-controls' },
            h('input', {
              'aria-label': t('search'),
              placeholder: t('search'),
              value: query,
              onChange: e => {
                setQuery(e.target.value);
                setOffset(0);
              },
            }),
            tab === 'issues'
              ? select(
                  severity,
                  setSeverity,
                  ['all', 'blocking', 'degraded', 'maintenance', 'info'],
                  'impact',
                )
              : null,
            tab === 'issues'
              ? select(level, setLevel, ['all', 'static', 'risk'], 'evidence')
              : null,
            tab === 'issues'
              ? select(
                  disposition,
                  setDisposition,
                  ['all', 'open', 'accepted', 'ignored', 'expected'],
                  'states',
                )
              : null,
          ),
          pageControls(),
          items.length
            ? items.map(item =>
                h(
                  'details',
                  { key: item.id, className: 'apc-row' },
                  h(
                    'summary',
                    null,
                    item.title ?? item.name,
                    tab === 'issues'
                      ? h(
                          'span',
                          { className: 'apc-badge' },
                          `${t(item.severity)} · ${t(item.evidenceLevel)} · ${t(item.disposition)}`,
                        )
                      : h('span', { className: 'apc-badge' }, item.kind),
                  ),
                  h('p', { className: 'apc-muted' }, item.path ?? item.scope),
                  h(
                    'details',
                    null,
                    h('summary', null, '技术详情（排查时再看）'),
                    h('small', null, `${t('fingerprint')}: ${item.fingerprint ?? t('unknown')}`),
                  ),
                  tab === 'objects'
                    ? h(
                        React.Fragment,
                        null,
                        item.description ? h('p', null, item.description) : null,
                        details('states', pre(item.states)),
                        details('sources', pre(item.sources)),
                      )
                    : h(
                        React.Fragment,
                        null,
                        h('h3', null, t('impact')),
                        h('p', null, item.impact),
                        h('h3', null, t('evidence')),
                        (item.evidence ?? []).map((e, i) =>
                          h(
                            'div',
                            { key: i },
                            h('small', null, `${e.path ?? ''}:${e.line ?? '?'}`),
                            pre(e.excerpt),
                          ),
                        ),
                        (item.gaps ?? []).map((g, i) =>
                          h('p', { key: i, className: 'apc-muted' }, text(g)),
                        ),
                        h('h3', null, t('suggestions')),
                        (item.suggestions ?? []).map((s, i) =>
                          h(
                            'div',
                            { key: i },
                            h('strong', null, s.title),
                            h('p', null, s.action),
                            h('p', null, s.verification),
                          ),
                        ),
                        h(
                          'div',
                          { className: 'apc-controls' },
                          ...['open', 'accepted', 'ignored', 'expected'].map(state =>
                            btn(
                              state,
                              () =>
                                run({
                                  action: 'disposition',
                                  scanId: chosenId,
                                  issueId: item.id,
                                  state,
                                }),
                              item.disposition === state,
                              { key: state },
                            ),
                          ),
                        ),
                      ),
                ),
              )
            : h('p', null, t('noMatches')),
          pageControls(),
        );
      else if (tab === 'diagnose')
        content = h(
          React.Fragment,
          null,
          h('p', { className: 'apc-muted' }, t('limits')),
          h('textarea', {
            'aria-label': t('symptom'),
            placeholder: t('symptom'),
            value: symptom,
            maxLength: 3000,
            onChange: e => setSymptom(e.target.value),
          }),
          btn(
            'plan',
            async () => {
              const result = await run({ action: 'diagnose', scanId: chosenId, symptom });
              if (result) setPlan(result);
            },
            !symptom.trim(),
          ),
          plan ? pre(plan) : null,
        );
      else if (tab === 'repair') content = h('p', null, t('limits'));
      else if (tab === 'history')
        content = h(
          React.Fragment,
          null,
          h('p', null, t('restoreLimit')),
          h(
            'div',
            { className: 'apc-controls' },
            btn('exportMd', () => exportReport('markdown'), !chosenId),
            btn('exportJson', () => exportReport('json'), !chosenId),
          ),
          h('p', { className: 'apc-muted' }, t('privacy')),
          history.map(r =>
            h(
              'div',
              { className: 'apc-row', key: r.id },
              h('strong', null, new Date(r.startedAt).toLocaleString()),
              h(
                'p',
                null,
                `${t(r.status)} · ${r.objectCount} ${t('objects')} · ${r.issueCount} ${t('issues')}`,
              ),
              btn('show', () => {
                setScanId(r.id);
                setTab('overview');
              }),
            ),
          ),
          !history.length ? h('p', null, t('empty')) : null,
        );
      return h(
        'div',
        { className: 'apc' },
        h('style', null, css),
        h(
          'div',
          { className: 'apc-inner' },
          h(
            'header',
            null,
            h('h1', null, t('title')),
            h('p', { className: 'apc-muted' }, t('intro')),
          ),
          h(
            'div',
            { className: 'apc-controls' },
            btn(
              'scan',
              async () => {
                const r = await run({ action: 'start' });
                if (r) {
                  setScanId('');
                  setStatus(s => ({ ...s, active: r }));
                }
              },
              Boolean(status?.active),
              { className: 'apc-primary' },
            ),
            btn('stop', () => run({ action: 'cancel' }), !status?.active),
            btn('refresh', async () => {
              const s = await run({ action: 'status' });
              if (s) setStatus(s);
              const list = await run({ action: 'history' });
              if (list) setHistory(list.items);
            }),
          ),
          status?.active
            ? h(
                'div',
                { className: 'apc-status', role: 'status', 'aria-live': 'polite' },
                `${t(status.active.status)} · ${t(status.active.progress?.phase ?? 'collecting')} · ${t('discovered')} ${status.active.progress?.discovered ?? 0} · ${t('processed')} ${status.active.progress?.processed ?? 0}`,
              )
            : null,
          h('p', { className: 'apc-muted' }, t('closeScan')),
          error
            ? h('p', { role: 'alert', className: 'apc-error' }, `${t('failed')}: ${error}`)
            : null,
          (status?.warnings ?? []).map((w, i) => h('p', { key: i, className: 'apc-muted' }, w)),
          h(
            'nav',
            { 'aria-label': t('title'), className: 'apc-nav' },
            ...['overview', 'objects', 'issues', 'diagnose', 'repair', 'history'].map(name =>
              btn(
                name,
                () => {
                  setTab(name);
                  setOffset(0);
                },
                false,
                { key: name, 'aria-current': tab === name ? 'page' : undefined },
              ),
            ),
          ),
          content,
        ),
      );
    }
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }));
        const t = ctx.locale.bind(NS);
        ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: ID, locale: NS }, Panel),
        );
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: ID, order: 20, label: () => t('title'), locale: NS },
            Icon,
          ),
        );
        ctx.slots.inject('plugins.bundle.config', () =>
          ctx.slots.register(
            { name: 'plugins.bundle.config', key: '@local/ai-plugin-clinic', locale: NS },
            Panel,
          ),
        );
        ctx.slots.inject('plugins.row.config', () =>
          ctx.slots.register(
            {
              name: 'plugins.row.config',
              key: '@local/ai-plugin-clinic#ai-plugin-clinic',
              locale: NS,
            },
            Panel,
          ),
        );
      },
    };
  },
});
