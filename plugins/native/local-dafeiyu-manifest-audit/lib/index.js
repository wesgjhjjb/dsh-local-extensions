// Host half of the manifest audit plugin. It reads only the files the user picks
// and analyses their text with lib/manifest-audit.js. It is a static, manifest-only
// check: it never installs, loads, executes or sandboxes a plugin, and it makes no
// claim about runtime health, timing or token usage.

import { analyzeDocuments } from './manifest-audit.js';

export const name = 'local-dafeiyu-manifest-audit';

/** Files one picker call may return, and the bytes this plugin will read per file. */
const MAX_FILES = 4;
const MAX_FILE_BYTES = 4 * 1024 * 1024;

function picker(action) {
  return { type: 'pickFile', action, maxFiles: MAX_FILES };
}

/** Decode picked bytes as UTF-8, or return null when they are unusable. */
function decodeText(bytes) {
  if (bytes === null || bytes === undefined) return null;
  let view;
  if (bytes instanceof Uint8Array) view = bytes;
  else if (typeof ArrayBuffer !== 'undefined' && bytes instanceof ArrayBuffer) view = new Uint8Array(bytes);
  else return null;
  if (view.byteLength === 0) return '';
  if (view.byteLength > MAX_FILE_BYTES) return null;
  return new TextDecoder('utf-8', { fatal: false }).decode(view);
}

function factValue(fact) {
  if (!fact) return '—';
  return Array.isArray(fact.value) ? fact.value.join(', ') : String(fact.value ?? '—');
}

/** Everything the view binds to. Flat values only, so the App draws without logic. */
function displayOf(report) {
  const documents = report.counts.documents;
  const risks = report.risks.length;
  const facts = Array.isArray(report.facts) ? report.facts : [];
  const pick = (id) => facts.find((fact) => fact.id === id);
  const statusText = documents === 0
    ? '没有读到可用数据：' + (report.unknowns[0]?.message ?? '请先选择 package.json 或 package-lock.json')
    : '已读 ' + documents + ' 个文件，发现 ' + risks + ' 条风险。';
  return {
    statusText,
    hasData: documents > 0,
    factItems: facts.slice(0, 6).map((fact) => [String(fact.label), factValue(fact)]),
    riskItems: report.risks.slice(0, 12).map((risk) => ({
      title: String(risk.message),
      subtitle: String(risk.id),
      tone: 'warn',
    })),
    riskText: risks === 0 && documents > 0 ? '已读文件中没有发现风险。' : '',
    unknownText: report.unknowns.length > 0
      ? '未判定：' + report.unknowns.map((item) => item.kind).join('、')
      : '',
    packageCount: factValue(pick('packages-seen')),
  };
}

const EMPTY_DISPLAY = Object.freeze({
  statusText: '尚未选择文件。',
  hasData: false,
  factItems: [],
  riskItems: [],
  riskText: '',
  unknownText: '',
  packageCount: '—',
});

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.panel('manifests', {
      view: (scope, caps) => {
        const en = String((caps && caps.locale) || '').startsWith('en');
        const filesCapable = Boolean(caps && caps.features && caps.features.includes('files'));
        const children = [
          {
            type: 'callout',
            tone: 'info',
            text: '只看清单文件的静态检查：不安装、不加载、不执行插件，不代表运行时健康。',
          },
        ];
        if (!filesCapable) {
          children.push({
            type: 'callout',
            tone: 'warn',
            text: '当前 App 不支持选择文件，无法读取清单。请更新 App 后再试。',
          });
          return { type: 'stack', title: '清单诊断', children };
        }
        children.push({ type: 'callout', tone: 'info', text: { $: 'data.statusText' } });
        children.push({ type: 'keyValue', items: { $: 'data.factItems' } });
        children.push({ type: 'list', items: { $: 'data.riskItems' } });
        if (!en) children.push({ type: 'text', text: { $: 'data.riskText' }, tone: 'muted' });
        children.push({ type: 'text', text: { $: 'data.unknownText' }, tone: 'muted' });
        children.push({
          type: 'actions',
          items: [{ label: en ? 'Pick files' : '选择清单', action: 'pick', style: 'primary' }],
        });
        return { type: 'stack', title: '清单诊断', children };
      },
      data: (scope, emit) => {
        emit(EMPTY_DISPLAY);
        return () => {};
      },
      actions: {
        pick: () => picker('analyzed'),
        analyzed: async (scope, event) => {
          const value = event && event.value;
          if (!value || value.status === 'cancelled') return { toast: '已取消选择' };
          if (value.status === 'error') return { toast: '选择文件失败' };
          const files = Array.isArray(value.files) ? value.files : [];
          if (files.length === 0) return { toast: '没有选中文件' };

          const documents = [];
          const skipped = [];
          for (const file of files) {
            const label = file && typeof file.name === 'string' ? file.name : '(unnamed)';
            if (!file || typeof file.handle !== 'string') {
              skipped.push({ kind: 'no-handle', document: label, message: '应用没有返回可读句柄' });
              continue;
            }
            if (typeof file.bytes === 'number' && file.bytes > MAX_FILE_BYTES) {
              skipped.push({ kind: 'too-large', document: label, message: '超过 ' + MAX_FILE_BYTES + ' 字节上限' });
              continue;
            }
            let bytes;
            try {
              bytes = await ctx.dshGo.readPickedFile(file.handle);
            } catch (error) {
              skipped.push({ kind: 'unreadable', document: label, message: '句柄读不到内容' });
              continue;
            }
            const text = decodeText(bytes);
            if (text === null) {
              skipped.push({ kind: 'unreadable', document: label, message: '内容不是可读的 UTF-8 文本' });
              continue;
            }
            documents.push({ name: label, text });
          }

          const { report } = analyzeDocuments(documents);
          if (skipped.length > 0) {
            report.unknowns = report.unknowns.concat(skipped);
            report.counts.unknowns = report.unknowns.length;
          }
          return { patch: { ...displayOf(report), report } };
        },
      },
    });
  });
}
