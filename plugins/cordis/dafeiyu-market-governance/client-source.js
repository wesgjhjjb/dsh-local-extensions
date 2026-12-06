import React from 'react';
import zh from './locale/zh.json';
import en from './locale/en.json';
import marketCore from './market-core.cjs';
import skillCore from './skill-audit-core.cjs';

const PACKAGE_ID = '@local/dafeiyu-market-governance';
const NS = 'dafeiyuMarketGovernance';
const FEATURE_BUNDLE = '@deepseek-ai/dsh-experimental-plugin-market-bundle';
const PAGE_SIZE = 25;
const MAX_SKILL_FILES = 500;
const MAX_SKILL_FILE_BYTES = 512 * 1024;
const MAX_SKILL_TOTAL_BYTES = 16 * 1024 * 1024;
const TEXT_EXTENSIONS = new Set(['.md', '.txt', '.json', '.yaml', '.yml', '.js', '.mjs', '.cjs', '.ts', '.sh', '.ps1', '.py', '.toml']);
const { RECOMMENDED_INDEXES, mergeIndexUrls, assessInstall, summarizeDuplicates, findConflicts } = marketCore;
const { auditSkillFiles } = skillCore;
const h = React.createElement;

const CSS = ".dmg{box-sizing:border-box;min-height:100%;padding:24px 28px 56px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:14px/1.55 system-ui,sans-serif}\n.dmg *{box-sizing:border-box}\n.dmg h1{font-size:23px;margin:0 0 4px}\n.dmg h3{font-size:15px;margin:12px 0 5px}\n.dmg p{margin:6px 0}\n.dmg ul{padding-left:20px}\n.dmg-muted{color:var(--dsw-alias-label-secondary)}\n.dmg-small{font-size:12px;color:var(--dsw-alias-label-secondary)}\n.dmg-toolbar,.dmg-tabs,.dmg-row-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}\n.dmg-tabs{border-bottom:1px solid var(--dsw-alias-border-l2);padding:6px 0 12px}\n.dmg button,.dmg input,.dmg select{font:inherit;color:inherit;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px 11px}\n.dmg button{cursor:pointer}\n.dmg button:hover{background:var(--dsw-alias-interactive-bg-hover)}\n.dmg button:disabled{opacity:.5;cursor:default}\n.dmg .dmg-primary{background:var(--dsw-alias-bg-module-platform);font-weight:600}\n.dmg :focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:2px}\n.dmg input[type=search]{min-width:190px;flex:1}\n.dmg-hero{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:18px 20px;margin:4px 0 14px;background:var(--dsw-alias-bg-module-platform);overflow-wrap:anywhere}.dmg-hero-kicker{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);margin:0 0 6px}.dmg-hero-body{font-size:16px;line-height:1.6;margin:0 0 12px}.dmg-hero-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.dmg-tab-hint{font-size:12px;color:var(--dsw-alias-label-secondary);margin:0 0 10px}.dmg-list{margin:0;padding-left:18px}.dmg-list li{margin:3px 0}.dmg-card{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:13px 15px;margin:10px 0;overflow-wrap:anywhere}\n.dmg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}\n.dmg-metric{font-size:21px;font-weight:650}\n.dmg-tag{display:inline-block;border:1px solid var(--dsw-alias-border-l2);border-radius:99px;padding:1px 8px;margin:2px 4px 2px 0;font-size:12px}\n.dmg-warning{border-inline-start:3px solid var(--dsw-alias-label-secondary);padding:8px 12px;margin:10px 0;background:var(--dsw-alias-bg-module-platform)}\n.dmg-error{border-inline-start:3px solid var(--dsw-alias-label-primary);padding:8px 12px;margin:10px 0}\n.dmg-row{padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l2);overflow-wrap:anywhere}\n.dmg-confirm{border:1px solid var(--dsw-alias-border-l2);padding:12px;border-radius:8px;margin:12px 0}\n.dmg-checks{display:grid;gap:7px}\n.dmg-checks label{display:flex;gap:7px;align-items:flex-start}\n.dmg code,.dmg pre{font:12px/1.5 ui-monospace,monospace;overflow-wrap:anywhere}\n.dmg pre{white-space:pre-wrap;background:var(--dsw-alias-bg-module-platform);padding:10px;border-radius:8px}\n.dmg a{color:inherit;text-decoration:underline;text-underline-offset:2px}\n@media (max-width:640px){.dmg{padding:16px}}";

function unwrap(answer) {
  if (!answer || answer.ok !== true) throw new Error(answer?.error?.message || 'Host Remote request failed');
  return answer.value;
}
function textFor(ctx, value, fallback) {
  if (typeof value === 'string') return value;
  if (value && typeof ctx.locale.resolveText === 'function') return ctx.locale.resolveText(value);
  return fallback || '';
}
function errorText(error) {
  return error && typeof error.message === 'string' ? error.message : String(error || 'Unknown error');
}
function saveJson(filename, value) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
function recommendedLabel(id, t) {
  const row = RECOMMENDED_INDEXES.find((item) => item.id === id);
  return row ? t('source_' + id) : id;
}

export default {
  inject: ['slots', 'locale', 'remote', 'remote.pluginManager'],
  apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh: zh.strings, en: en.strings }));
    const t = ctx.locale.bind(NS);

    function MarketTab(owner) {
      const [tab, setTab] = React.useState('overview');
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState('');
      const [notice, setNotice] = React.useState('');
      const [marketAvailable, setMarketAvailable] = React.useState(false);
      const [indexes, setIndexes] = React.useState([]);
      const [indexUrl, setIndexUrl] = React.useState('');
      const [listing, setListing] = React.useState(null);
      const [queryText, setQueryText] = React.useState('');
      const [category, setCategory] = React.useState('');
      const [categoryCounts, setCategoryCounts] = React.useState([]);
      const [sourceSelection, setSourceSelection] = React.useState([]);
      const [sourcePreview, setSourcePreview] = React.useState(null);
      const [duplicates, setDuplicates] = React.useState(null);
      const [candidate, setCandidate] = React.useState(null);
      const [inventory, setInventory] = React.useState([]);
      const [pluginRows, setPluginRows] = React.useState([]);
      const [conflicts, setConflicts] = React.useState([]);
      const [versionLists, setVersionLists] = React.useState({});
      const [pendingUpdate, setPendingUpdate] = React.useState(null);
      const [updateResult, setUpdateResult] = React.useState(null);
      const [marketBundle, setMarketBundle] = React.useState(null);
      const [pendingSetup, setPendingSetup] = React.useState(null);
      const [skillReport, setSkillReport] = React.useState(null);
      const [skillBusy, setSkillBusy] = React.useState(false);

      const namespace = (service) => {
        const scoped = typeof ctx.get === 'function' ? ctx.get('remote.' + service) : undefined;
        if (scoped) return scoped;
        return ctx.remote && ctx.remote[service];
      };
      const call = (service, method, ...args) => {
        const target = namespace(service);
        if (!target || typeof target[method] !== 'function') return Promise.reject(new Error(t('remoteUnavailable')));
        return Promise.resolve().then(() => target[method](...args)).then(unwrap);
      };

      const refreshAll = async () => {
        setBusy(true);
        setError('');
        const [bundlesAnswer, pluginsAnswer, indexesAnswer] = await Promise.allSettled([
          call('pluginManager', 'listBundles'),
          call('pluginManager', 'listPlugins'),
          call('pluginMarket', 'listIndexes'),
        ]);
        if (bundlesAnswer.status === 'fulfilled') {
          const all = bundlesAnswer.value;
          const present = all.filter((bundle) => bundle.installed || bundle.enabled);
          setInventory(all);
          setConflicts(findConflicts(present));
          setMarketBundle(all.find((bundle) => bundle.name === FEATURE_BUNDLE) || null);
        } else {
          setError(t('managerUnavailable') + ': ' + errorText(bundlesAnswer.reason));
        }
        if (pluginsAnswer.status === 'fulfilled') setPluginRows(pluginsAnswer.value);
        if (indexesAnswer.status === 'fulfilled') {
          setIndexes(indexesAnswer.value);
          setMarketAvailable(true);
          if (!indexUrl && indexesAnswer.value.length) setIndexUrl(indexesAnswer.value[0].url);
        } else {
          setMarketAvailable(false);
          setError('');
          if (bundlesAnswer.status === 'fulfilled') setMarketBundle(bundlesAnswer.value.find((bundle) => bundle.name === FEATURE_BUNDLE) || null);
        }
        setBusy(false);
      };

      React.useEffect(() => {
        let alive = true;
        const load = async () => {
          await refreshAll();
          if (!alive) return;
        };
        load().catch((e) => { if (alive) setError(errorText(e)); });
        return () => { alive = false; };
      }, []);

      const loadPage = async (reset) => {
        if (!indexUrl) { setError(t('noSources')); return; }
        setBusy(true);
        setError('');
        try {
          const offset = reset || !listing ? 0 : listing.nextOffset;
          if (offset === null) return;
          const sort = { kind: 'index' };
          const searchQuery = {
            ...(queryText.trim() ? { text: queryText.trim() } : {}),
            ...(category ? { category } : {}),
            sort,
            offset,
            limit: PAGE_SIZE,
            ...(!reset && listing ? { fetchedAt: listing.fetchedAt } : {}),
          };
          const page = await call('pluginMarket', 'search', indexUrl, searchQuery);
          setListing((previous) => reset || !previous ? page : { ...page, entries: previous.entries.concat(page.entries) });
          setMarketAvailable(true);
          setCandidate(null);
          setError('');
        } catch (e) {
          setError(errorText(e));
        } finally { setBusy(false); }
      };

      React.useEffect(() => {
        if (marketAvailable && indexUrl) loadPage(true);
      }, [indexUrl, marketAvailable]);

      const appendRecommendations = async () => {
        const next = mergeIndexUrls(indexes.map((item) => item.url), sourceSelection);
        setSourcePreview(next);
      };
      const saveRecommendations = async () => {
        if (!sourcePreview) return;
        setBusy(true);
        setError('');
        try {
          await call('pluginMarket', 'setIndexes', sourcePreview);
          setSourcePreview(null);
          setSourceSelection([]);
          setNotice(t('sourcesSaved'));
          await refreshAll();
        } catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
      };
      const toggleSource = (id) => setSourceSelection((current) => current.includes(id) ? current.filter((value) => value !== id) : current.concat(id));

      const computeCategoryCounts = async () => {
        const metadata = listing?.metadata;
        if (!metadata || !indexUrl) return;
        const categories = Object.entries(metadata.categories || {}).slice(0, 40);
        setBusy(true);
        setError('');
        const results = [];
        for (let start = 0; start < categories.length; start += 4) {
          const group = categories.slice(start, start + 4);
          const answers = await Promise.allSettled(group.map(async ([id, declaration]) => {
            const page = await call('pluginMarket', 'search', indexUrl, { category: id, sort: { kind: 'index' }, offset: 0, limit: 1, fetchedAt: listing.fetchedAt });
            return { id, title: textFor(ctx, declaration.title, id), total: page.total };
          }));
          for (let i = 0; i < answers.length; i += 1) {
            const answer = answers[i];
            if (answer.status === 'fulfilled') results.push(answer.value);
            else results.push({ id: group[i][0], title: group[i][0], error: errorText(answer.reason) });
          }
        }
        setCategoryCounts(results);
        setBusy(false);
      };

      const compareSamples = async () => {
        if (indexes.length < 2) { setDuplicates({ duplicates: [], coverage: { sourceCount: indexes.length, entryCount: 0, partial: true } }); return; }
        setBusy(true);
        setError('');
        const sampledIndexes = indexes.slice(0, 8);
        const samples = await Promise.allSettled(sampledIndexes.map(async (source) => {
          const result = await call('pluginMarket', 'search', source.url, { sort: { kind: 'index' }, offset: 0, limit: PAGE_SIZE });
          return { url: source.url, entries: result.entries };
        }));
        const valid = samples.filter((result) => result.status === 'fulfilled').map((result) => result.value);
        const summary = summarizeDuplicates(valid);
        summary.coverage.partial = true;
        summary.coverage.failedSources = samples.filter((result) => result.status === 'rejected').length;
        summary.coverage.unsampledSources = indexes.length - sampledIndexes.length;
        setDuplicates(summary);
        setBusy(false);
      };

      const preflight = async (entry) => {
        const version = entry.versions.find((item) => item.version === entry.defaultVersion) || entry.versions[0];
        if (!version) { setError(t('noVersion')); return; }
        setBusy(true);
        setError('');
        setCandidate({ entry, version, checking: true, evaluation: null, inspection: null });
        try {
          const options = version.install.registry ? { registry: version.install.registry } : undefined;
          const inspection = await call('pluginManager', 'inspect', version.install.spec, options);
          const evaluation = assessInstall(entry, version, inspection);
          setCandidate({ entry, version, checking: false, evaluation, inspection });
        } catch (e) {
          setCandidate({ entry, version, checking: false, evaluation: { status: 'unknown', reasons: [errorText(e)] }, inspection: null });
        } finally { setBusy(false); }
      };

      const installCandidate = () => {
        if (!candidate || candidate.evaluation?.status !== 'ready' || !candidate.evaluation.install) return;
        owner.install(candidate.evaluation.install);
        setCandidate(null);
        setNotice(t('installDialogOpened'));
      };

      const getVersions = async (bundle) => {
        setBusy(true);
        setError('');
        try {
          const result = await call('pluginManager', 'listVersions', bundle.name);
          setVersionLists((current) => ({ ...current, [bundle.name]: result }));
        } catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
      };
      const performUpdate = async () => {
        if (!pendingUpdate) return;
        setBusy(true);
        setError('');
        try {
          const result = await call('pluginManager', 'updateBundle', pendingUpdate.bundle.name, pendingUpdate.version.version, { registry: pendingUpdate.list.registry });
          setUpdateResult({ name: pendingUpdate.bundle.name, value: result });
          setPendingUpdate(null);
          await refreshAll();
        } catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
      };
      const exportInventory = () => saveJson('dsh-plugin-inventory-audit.json', {
        exportedAt: new Date().toISOString(),
        purpose: 'inventory snapshot for audit; not a restorable profile backup',
        bundles: inventory.filter((bundle) => bundle.installed || bundle.enabled).map((bundle) => ({
          name: bundle.name, version: bundle.version || null, enabled: bundle.enabled,
          installed: bundle.installed, availability: bundle.availability,
          error: bundle.error?.code || null,
          rows: (bundle.rows || []).map((row) => ({ rowId: row.rowId, moduleName: row.moduleName, enabled: row.enabled ?? null })),
        })),
      });

      const auditSelectedFiles = async (event) => {
        const chosen = Array.from(event.currentTarget.files || []).filter((file) => !String(file.webkitRelativePath || '').split('/').some((segment) => segment === 'node_modules' || segment === '.git'));
        setSkillReport(null);
        if (!chosen.length) return;
        // The audit core reports partial coverage when a selection exceeds its file limit.
        let totalBytes = 0;
        const candidates = [];
        for (const file of chosen) {
          const path = String(file.webkitRelativePath || file.name).replace(/\\/g, '/');
          if (path.startsWith('/') || /^[a-zA-Z]:/.test(path) || path.split('/').includes('..')) continue;
          const dot = path.lastIndexOf('.');
          const extension = dot >= 0 ? path.slice(dot).toLowerCase() : '';
          if (!TEXT_EXTENSIONS.has(extension)) continue;
          if (file.size > MAX_SKILL_FILE_BYTES) { setError(t('skillIndividualLimit') + ': ' + path); return; }
          totalBytes += file.size;
          if (totalBytes > MAX_SKILL_TOTAL_BYTES) { setError(t('skillTotalLimit')); return; }
          candidates.push({ file, path });
        }
        setSkillBusy(true);
        setError('');
        try {
          const rows = [];
          for (const item of candidates) rows.push({ path: item.path, size: item.file.size, text: await item.file.text() });
          const report = auditSkillFiles(rows);
          setSkillReport({ ...report, inputFiles: chosen.length, textFiles: rows.length, networkRequests: 0, execution: false });
        } catch (e) { setError(errorText(e)); }
        finally { setSkillBusy(false); }
      };

      const managerBundles = inventory.filter((bundle) => bundle.installed || bundle.enabled || bundle.error);
      const activeIndex = indexes.find((item) => item.url === indexUrl);
      const stats = listing ? { total: listing.total, categories: Object.keys(listing.metadata.categories || {}).length } : null;

      const marketSetup = () => {
        if (marketAvailable) return null;
        const bundle = marketBundle;
        const content = [];
        content.push(h('p', { key: 'p' }, t('marketServiceMissing')));
        if (bundle && bundle.optional && !bundle.enabled) {
          content.push(button(t('enableIndexFeature'), () => setPendingSetup({ kind: 'enable', bundle }), false, 'dmg-primary', 'enable-feature'));
        } else if (bundle && !bundle.optional && bundle.installTarget && !bundle.installed) {
          content.push(h('p', { className: 'dmg-small', key: 'spec' }, bundle.installTarget.spec));
          content.push(button(t('installIndexFeature'), () => setPendingSetup({kind:'install',bundle}), false, 'dmg-primary', 'install-feature'));
        } else if (bundle && bundle.installed && !bundle.enabled) {
          content.push(button(t('enableIndexFeature'), () => setPendingSetup({kind:'enable',bundle}), false, '', 'enable-feature'));
        } else {
          content.push(h('p', { className: 'dmg-small', key: 'manual' }, bundle && bundle.enabled ? t('marketRestartHint') : t('marketManualHelp')));
        }
        return h('div', { className: 'dmg-warning', role: 'status' }, content);
      };
      const button = (label, action, disabled, className, key) => h('button', { type:'button', onClick:action, disabled:!!disabled, className:className || '', key }, label);
      const card = (title, children, key) => h('section', { className:'dmg-card', key }, h('h3', null, title), children);
      const tag = (text, key) => h('span', { className:'dmg-tag', key }, text);
      const row = (title, body, key) => h('div', { className:'dmg-row', key }, h('strong', null, title), h('div', null, body));
      const sourceName = (index) => textFor(ctx, index.title, index.url);
      const renderIndexView = () => {
        const categories = Object.entries(listing?.metadata.categories || {});
        return h(React.Fragment, null,
          marketSetup(),
          h('div', { className:'dmg-toolbar' },
            h('select', { value:indexUrl, onChange:(event) => { setIndexUrl(event.target.value); setListing(null); setCategory(''); setCategoryCounts([]); } },
              h('option', { value:'' }, t('chooseSource')),
              ...indexes.map((index) => h('option', { value:index.url, key:index.url }, sourceName(index))),
            ),
            h('input', { type:'search', value:queryText, placeholder:t('searchPlaceholder'), onChange:(event) => setQueryText(event.target.value) }),
            h('select', { value:category, onChange:(event) => setCategory(event.target.value) },
              h('option', { value:'' }, t('allCategories')),
              ...categories.map(([id,item]) => h('option', { value:id, key:id }, textFor(ctx,item.title,id))),
            ),
            button(t('search'), () => loadPage(true), busy || !marketAvailable, 'dmg-primary', 'search'),
            button(t('categoryCounts'), computeCategoryCounts, busy || !listing, '', 'counts'),
            button(t('compareSamples'), compareSamples, busy || indexes.length < 2, '', 'compare'),
          ),
          listing ? h('div', { className:'dmg-grid' },
            card(t('declaredItems'), h('div', { className:'dmg-metric' }, String(listing.total)), 'total'),
            card(t('declaredCategories'), h('div', { className:'dmg-metric' }, String(categories.length)), 'categories'),
            card(t('sourceFetchedAt'), h('div', { className:'dmg-small' }, new Date(listing.fetchedAt).toLocaleString()), 'fetched'),
          ) : null,
          categoryCounts.length ? card(t('categoryCounts'), h('div', null, ...categoryCounts.map((item) => row(item.title, item.error || (item.total + ' ' + t('entries')), item.id))), 'cat-counts') : null,
          duplicates ? card(t('sampleDuplicates'), h(React.Fragment, null,
            h('p', { className:'dmg-small' }, t('sampleCoverage') + ': ' + duplicates.coverage.entryCount + ' / ' + duplicates.coverage.sourceCount + ' / ' + duplicates.coverage.failedSources + ' / ' + duplicates.coverage.unsampledSources),
            duplicates.duplicates.length ? duplicates.duplicates.slice(0,50).map((item) => row(item.name, item.sources.join(', '), item.name)) : h('p', null, t('noSampleDuplicates')),
          ), 'duplicates') : null,
          listing?.entries?.length ? card(t('entries'), h('div', null, ...listing.entries.map((entry) => {
            const version = entry.versions.find((item) => item.version === entry.defaultVersion) || entry.versions[0];
            const labels = entry.metadata.labels || [];
            const compatible = version?.compatibility?.compatible;
            return h('article', { className:'dmg-row', key:entry.name },
              h('strong', null, textFor(ctx, entry.title, entry.name)),
              h('div', { className:'dmg-small' }, entry.name + ' · ' + (entry.author || t('unknown')) + (version ? ' · ' + version.version : '')),
              h('p', null, textFor(ctx, entry.description, '')),
              h('div', null,
                tag(compatible === true ? t('compatible') : compatible === false ? t('incompatible') : t('unknown'), 'compat'),
                tag(t('installed') + ': ' + entry.installation.status + (entry.installation.installedVersion ? ' ' + entry.installation.installedVersion : ''), 'installed'),
                ...labels.slice(0,6).map((label) => tag(label, label)),
              ),
              h('div', { className:'dmg-small' }, version?.source?.type === 'npm' ? entry.name + '@' + version.version + (version.source.registry ? ' · ' + version.source.registry : '') : t('sourceNotSupported')),
              button(t('preflight'), () => preflight(entry), busy || !version, '', 'preflight'),
            );
          }))) : listing ? h('p', { className:'dmg-muted' }, t('noEntries')) : null,
          listing?.nextOffset !== null && listing ? button(t('loadMore'), () => loadPage(false), busy, '', 'more') : null,
          candidate ? card(t('preflightResult'), h(React.Fragment, null,
            h('p', null, candidate.entry.name + '@' + candidate.version.version),
            candidate.checking ? h('p', { role:'status' }, t('checking')) : null,
            candidate.evaluation ? h('p', { className: candidate.evaluation.status === 'ready' ? 'dmg-status' : 'dmg-warning', role:'status' }, t('preflightStatus') + ': ' + t(candidate.evaluation.status) + (candidate.evaluation.reasons.length ? ' — ' + candidate.evaluation.reasons.join('; ') : '')) : null,
            h('p', { className:'dmg-small' }, t('preflightLimit')),
            candidate.evaluation?.status === 'ready' ? button(t('confirmInstall'), installCandidate, busy, 'dmg-primary', 'confirm-install') : null,
            button(t('cancel'), () => setCandidate(null), false, '', 'cancel-preflight'),
          ), 'preflight') : null,
          indexes.length ? card(t('sources'), h('div', null, ...indexes.map((index) => row(sourceName(index), index.url + (index.error ? ' · ' + index.error : ''), index.url))), 'sources') : null,
          card(t('addRecommended'), h(React.Fragment, null,
            h('div', { className:'dmg-checks' }, ...RECOMMENDED_INDEXES.map((source) => h('label', { key:source.id },
              h('input', { type:'checkbox', checked:sourceSelection.includes(source.id), onChange:() => toggleSource(source.id) }),
              h('span', null, recommendedLabel(source.id,t) + ' — ' + source.url + ' · ' + source.trustNote),
            ))),
            h('div', { className:'dmg-row-actions' }, button(t('previewAdd'), appendRecommendations, !sourceSelection.length || busy, '', 'preview-add')),
            sourcePreview ? h(React.Fragment, null,
              h('p', { className:'dmg-small' }, t('willConfigure') + ': ' + sourcePreview.length),
              h('div', { className:'dmg-row-actions' }, button(t('confirmAdd'), saveRecommendations, busy, 'dmg-primary', 'confirm-add'), button(t('cancel'), () => setSourcePreview(null), false, '', 'cancel-add')),
            ) : null,
          ), 'add-sources'),
        );
      };
      const nextStep = () => {
        if (!marketAvailable) return { tab: 'market', hint: t('nextEnableIndex') };
        if (!indexes.length) return { tab: 'market', hint: t('nextAddIndex') };
        if (!candidate) return { tab: 'market', hint: t('nextPreflight') };
        if (!skillReport) return { tab: 'skills', hint: t('nextSkillReview') };
        return { tab: 'installed', hint: t('nextCheckUpdates') };
      };
      const renderOverview = () => {
        const step = nextStep();
        return h(React.Fragment, null,
          h('div', { className:'dmg-hero' },
            h('p', { className:'dmg-hero-kicker' }, t('kicker')),
            h('p', { className:'dmg-hero-body' }, t('heroBody')),
            h('div', { className:'dmg-hero-actions' },
              button(t('jump_' + step.tab) + ' →', () => setTab(step.tab), busy, 'dmg-primary', 'hero-jump'),
              h('span', { className:'dmg-small' }, step.hint),
            ),
          ),
          marketSetup(),
          h('div', { className:'dmg-grid' },
            card(t('configuredSources'), h('div', { className:'dmg-metric' }, String(indexes.length)), 'overview-indexes'),
            card(t('installedBundles'), h('div', { className:'dmg-metric' }, String(managerBundles.length)), 'overview-bundles'),
            card(t('installedRows'), h('div', { className:'dmg-metric' }, String(pluginRows.length)), 'overview-rows'),
            card(t('exactConflicts'), h('div', { className:'dmg-metric' }, String(conflicts.length)), 'overview-conflicts'),
          ),
          card(t('whatSolved'), h('ul', { className:'dmg-list' }, ...['featureDiscovery','preinstallChecks','compatibilityVisibility','localSkillReview','inventoryAndConflicts'].map((key) => h('li', { key }, t(key)))), 'solved'),
          card(t('limits'), h('p', null, t('honestLimits')), 'limits'),
        );
      };
      const renderInstalled = () => h(React.Fragment, null,
        h('div', { className:'dmg-toolbar' }, button(t('refresh'), refreshAll, busy, '', 'refresh'), button(t('exportInventory'), exportInventory, false, '', 'export')),
        h('p', { className:'dmg-small' }, t('snapshotNotBackup')),
        conflicts.length ? card(t('exactConflicts'), h('div', null, ...conflicts.map((item, index) => row(item.kind + ': ' + item.value, item.bundles.join(', '), index))), 'conflicts') : card(t('exactConflicts'), h('p', null, t('noExactConflicts')), 'no-conflicts'),
        ...managerBundles.map((bundle) => {
          const versions = versionLists[bundle.name];
          const available = versions && versions.status === 'listed' ? versions.versions : [];
          return card(bundle.name, h(React.Fragment, null,
            h('p', { className:'dmg-small' }, t('version') + ': ' + (bundle.version || t('unknown')) + ' · ' + t('enabled') + ': ' + String(bundle.enabled) + ' · ' + t('availability') + ': ' + bundle.availability),
            bundle.error ? h('p', { className:'dmg-warning' }, t('managerError') + ': ' + (bundle.error.code || 'unknown')) : null,
            h('p', { className:'dmg-small' }, t('rows') + ': ' + (bundle.rows || []).map((item) => item.moduleName).join(', ')),
            bundle.updatable ? button(t('checkVersions'), () => getVersions(bundle), busy, '', 'versions') : h('p', { className:'dmg-small' }, t('notUpdatable')),
            versions?.status === 'refused' ? h('p', { className:'dmg-warning' }, versions.problem + ': ' + versions.reason) : null,
            available.map((version) => h('div', { className:'dmg-row', key:version.version },
              h('strong', null, version.version),
              h('span', { className:'dmg-small' }, ' · ' + (version.prerelease ? t('prerelease') : t('stable')) + (version.incompatible ? ' · ' + t('incompatible') : '')),
              version.deprecated ? h('p', { className:'dmg-warning' }, t('deprecated') + ': ' + version.deprecated) : null,
              button(t('prepareUpdate'), () => setPendingUpdate({bundle,version,list:versions}), busy || !!version.incompatible || version.prerelease, '', 'update-' + version.version),
            )),
          ), bundle.name);
        }),
        pendingUpdate ? card(t('confirmUpdate'), h(React.Fragment, null,
          h('p', null, pendingUpdate.bundle.name + ' → ' + pendingUpdate.version.version),
          h('p', { className:'dmg-warning' }, t('updateRecoveryWarning')),
          h('div', { className:'dmg-row-actions' }, button(t('confirmUpdate'), performUpdate, busy, 'dmg-primary', 'confirm-update'), button(t('cancel'), () => setPendingUpdate(null), false, '', 'cancel-update')),
        ), 'pending-update') : null,
        updateResult ? card(t('updateResult'), h('pre', null, JSON.stringify(updateResult, null, 2)), 'update-result') : null,
      );
      const renderSkills = () => h(React.Fragment, null,
        h('p', { className:'dmg-muted' }, t('skillPrivacy')),
        h('div', { className:'dmg-file' }, h('input', { type:'file', multiple:true, webkitdirectory:'', onChange:auditSelectedFiles, disabled:skillBusy, 'aria-label':t('chooseSkillDirectory') })),
        h('p', { className:'dmg-small' }, t('skillLimits')),
        skillBusy ? h('p', { role:'status' }, t('scanningLocal')) : null,
        skillReport ? card(t('skillResults'), h(React.Fragment, null,
          h('p', null, t('skillFilesScanned') + ': ' + skillReport.filesScanned + ' · ' + t('skillFindings') + ': ' + skillReport.findings.length),
          h('p', { className:'dmg-small' }, t('skillCoverage') + ': ' + skillReport.status + ' · ' + t('networkRequests') + ': 0 · ' + t('executed') + ': no'),
          button(t('exportSkillReport'), () => saveJson('dsh-skill-static-review.json', skillReport), false, '', 'skill-export'),
          skillReport.skills.map((skill, index) => row(skill.name || skill.path, (skill.description || '') + ' · ' + skill.path, 'skill-' + index)),
          skillReport.findings.slice(0,100).map((finding, index) => {
            const where = finding.evidence || {};
            const location = (where.path || finding.path || '') + (where.line ? ':' + where.line : '');
            const detail = (finding.severity || '') + (location ? ' · ' + location : '') + (where.excerpt ? ' · ' + where.excerpt : '');
            return row(finding.title || finding.ruleId || t('finding'), detail, 'finding-' + index);
          }),
        ), 'skill-result') : null,
        card(t('skillSources'), h(React.Fragment, null,
          h('p', null, t('skillDirectoriesNotInstallable')),
          h('p', null, h('a', { href:'https://skills.sh', target:'_blank', rel:'noopener noreferrer' }, 'skills.sh'), ' · ', h('a', { href:'https://clawhub.ai', target:'_blank', rel:'noopener noreferrer' }, 'ClawHub')),
        ), 'skillsources'),
      );
      const renderGaps = () => card(t('hostGaps'), h('ul', null,
        h('li', null, t('gapPreSend')),
        h('li', null, t('gapGlobalHotkey')),
        h('li', null, t('gapNewSession')),
        h('li', null, t('gapSubagentModel')),
        h('li', null, t('gapTokenCost')),
        h('li', null, t('gapRollback')),
        h('li', null, t('gapSandbox')),
      ), 'host-gaps');

      const confirmSetup = async () => {
        if (!pendingSetup) return;
        const current = pendingSetup;
        setPendingSetup(null);
        if (current.kind === 'install') {
          owner.install({ spec:current.bundle.installTarget.spec, title:textFor(ctx,current.bundle.meta?.title,current.bundle.name), version:current.bundle.installTarget.version });
          return;
        }
        setBusy(true);
        setError('');
        try {
          const result = await call('pluginManager','setBundleEnabled',FEATURE_BUNDLE,true);
          setNotice(t('marketBundleEnabled') + ': ' + result.application);
          await refreshAll();
        } catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
      };

      const content = tab === 'overview' ? renderOverview() : tab === 'market' ? renderIndexView() : tab === 'installed' ? renderInstalled() : tab === 'skills' ? renderSkills() : renderGaps();
      return h('div', { className:'dmg' },
        h('style', null, CSS),
        h('header', null,
          h('h1', null, t('title')),
          h('p', { className:'dmg-muted' }, t('intro')),
          h('div', { className:'dmg-toolbar' }, button(t('refresh'), refreshAll, busy, '', 'refresh-top'), h('span', { className:'dmg-small', role:'status', 'aria-live':'polite' }, busy ? t('loading') : notice)),
        ),
        error ? h('p', { className:'dmg-error', role:'alert' }, error) : null,
        h('nav', { className:'dmg-tabs', 'aria-label':t('title') }, ...['overview','market','installed','skills','gaps'].map((name) => h('button', {
          type:'button', key:name, onClick:() => setTab(name), className: tab === name ? 'dmg-primary' : '',
          'aria-current': tab === name ? 'page' : undefined, title: t('na_' + name),
        }, t('tab_' + name)))),
        h('p', { className:'dmg-tab-hint' }, t('na_' + tab)),
        pendingSetup ? h('section', { className:'dmg-confirm', role:'alert' },
          h('strong', null, pendingSetup.kind === 'install' ? t('installMarketFeatureConfirm') : t('enableMarketFeatureConfirm')),
          h('p', null, t('marketFeatureChange')),
          h('div', { className:'dmg-row-actions' }, button(t('confirm'), confirmSetup, busy, 'dmg-primary', 'confirm-setup'), button(t('cancel'), () => setPendingSetup(null), false, '', 'cancel-setup')),
        ) : null,
        content,
      );
    }

    ctx.slots.inject('plugins.tab', () => ctx.slots.register({
      name:'plugins.tab', id:'dafeiyu-market-governance', label:() => t('tabLabel'), order:30, locale:NS,
    }, MarketTab));
  },
};
