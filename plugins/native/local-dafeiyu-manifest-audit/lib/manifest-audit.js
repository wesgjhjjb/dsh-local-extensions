// Pure manifest/lockfile diagnostics. No I/O, no network, no plugin execution.
// Callers hand in the text of files the user picked; every function here is a
// pure function of those documents, so it can be tested without a host.

/** Largest text this module will look at, per document. */
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** A dependency path such as node_modules/a/node_modules/b -> b. */
export function packageNameFromLockPath(path) {
  if (!hasText(path)) return null;
  const clean = path.replace(/\\/g, '/').replace(/\/+$/, '');
  const marker = 'node_modules/';
  const index = clean.lastIndexOf(marker);
  if (index < 0) return null;
  const rest = clean.slice(index + marker.length);
  if (rest === '') return null;
  const parts = rest.split('/');
  if (rest.startsWith('@')) return parts.length >= 2 ? parts[0] + '/' + parts[1] : null;
  return parts[0];
}

function parseDocument(document) {
  if (!document || typeof document !== 'object') {
    return { kind: 'unreadable', name: '(no document)', reason: 'document is not an object' };
  }
  const name = hasText(document.name) ? document.name.trim() : '(unnamed)';
  const text = typeof document.text === 'string' ? document.text : null;
  if (text === null) return { kind: 'unreadable', name, reason: 'no text was supplied' };
  if (text.length > MAX_DOCUMENT_BYTES) {
    return { kind: 'too-large', name, reason: 'larger than ' + MAX_DOCUMENT_BYTES + ' bytes' };
  }
  const trimmed = text.trim();
  if (trimmed === '') return { kind: 'empty', name, reason: 'the file is empty' };
  let data;
  try {
    data = JSON.parse(trimmed);
  } catch (error) {
    const detail = error && error.message ? String(error.message).slice(0, 120) : 'not valid JSON';
    return { kind: 'malformed', name, reason: detail };
  }
  if (!isRecord(data)) return { kind: 'malformed', name, reason: 'the JSON root is not an object' };
  return { kind: 'parsed', name, data };
}

/** Classify one parsed document by shape, never by its filename. */
function classify(name, data) {
  if (isRecord(data.packages) && hasText(String(data.lockfileVersion ?? ''))) return 'lockfile';
  if (isRecord(data.packages)) return 'lockfile';
  if (isRecord(data.dependencies) && hasText(data.name)) return 'manifest';
  if (hasText(data.name) && (data.dsh !== undefined || data.dshGo !== undefined)) return 'manifest';
  if (Array.isArray(data.profiles) || isRecord(data.profiles) || hasText(data.profile)) return 'profile';
  if (hasText(data.name)) return 'manifest';
  return 'unknown';
}

/** Collect every resolved copy of each package in a lockfile. */
function lockfileCopies(data) {
  const copies = new Map();
  const packages = isRecord(data.packages) ? data.packages : {};
  for (const path of Object.keys(packages)) {
    if (path === '') continue;
    const entry = packages[path];
    if (!isRecord(entry)) continue;
    const name = hasText(entry.name) ? entry.name.trim() : packageNameFromLockPath(path);
    if (!name) continue;
    const list = copies.get(name) || [];
    list.push({
      name,
      version: hasText(entry.version) ? entry.version.trim() : null,
      path,
      license: hasText(entry.license) ? entry.license.trim() : null,
    });
    copies.set(name, list);
  }
  return copies;
}

/** DSH declarations a plugin package is expected to carry. */
export const REQUIRED_BUNDLE_FIELDS = Object.freeze(['dsh.bundle.patch', 'engines.dsh']);

function readBundleFacts(data) {
  const dsh = isRecord(data.dsh) ? data.dsh : null;
  const bundle = dsh && isRecord(dsh.bundle) ? dsh.bundle : null;
  const engines = isRecord(data.engines) ? data.engines : null;
  const dshGo = isRecord(data.dshGo) ? data.dshGo : null;
  return {
    bundlePatch: bundle && hasText(bundle.patch) ? bundle.patch.trim() : null,
    enginesDsh: engines && hasText(engines.dsh) ? String(engines.dsh).trim() : null,
    hasDshGo: dshGo !== null,
    contributes: dshGo && isRecord(dshGo.contributes) ? dshGo.contributes : null,
  };
}

/** Contribution ids repeated across slots: the bridge rejects the duplicate. */
function repeatedContributionIds(contributes) {
  const seen = new Map();
  if (!isRecord(contributes)) return [];
  for (const slot of Object.keys(contributes)) {
    const rows = contributes[slot];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (!isRecord(row) || !hasText(row.id)) continue;
      const id = row.id.trim();
      const list = seen.get(id) || [];
      list.push(slot);
      seen.set(id, list);
    }
  }
  const repeated = [];
  for (const [id, slots] of seen) {
    if (slots.length > 1) repeated.push({ id, slots: Array.from(new Set(slots)) });
  }
  return repeated.sort((a, b) => a.id.localeCompare(b.id));
}

function versionParts(value) {
  return String(value)
    .replace(/^[^0-9]*/, '')
    .split(/[.+-]/)
    .slice(0, 3)
    .map((part) => Number.parseInt(part, 10))
    .map((part) => (Number.isFinite(part) ? part : 0));
}

function compareVersions(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

export function compareVersionStrings(left, right) {
  return compareVersions(left, right);
}

/**
 * Analyse documents the user supplied.
 * @param {{name: string, text: string}[]} documents
 * @param {{now?: () => string}} [options]
 */
export function analyzeDocuments(documents, options = {}) {
  const at = options.now ? options.now() : new Date().toISOString();
  const list = Array.isArray(documents) ? documents : [];

  const evidence = [];
  const facts = [];
  const risks = [];
  const unknowns = [];
  const parsed = [];

  for (const document of list) {
    const state = parseDocument(document);
    evidence.push({
      name: state.name,
      bytes: document && typeof document.text === 'string' ? document.text.length : 0,
    });
    if (state.kind !== 'parsed') {
      unknowns.push({ kind: state.kind, document: state.name, message: state.reason });
      continue;
    }
    parsed.push({ name: state.name, kind: classify(state.name, state.data), data: state.data });
  }

  const lockfiles = parsed.filter((item) => item.kind === 'lockfile');
  const manifests = parsed.filter((item) => item.kind === 'manifest');
  const profileDocs = parsed.filter((item) => item.kind === 'profile');
  const unidentified = parsed.filter((item) => item.kind === 'unknown');

  for (const item of unidentified) {
    unknowns.push({
      kind: 'unclassified',
      document: item.name,
      message: 'no lockfile, manifest or profile shape was recognised; nothing was concluded',
    });
  }

  const copiesByName = new Map();
  for (const lock of lockfiles) {
    for (const [name, rows] of lockfileCopies(lock.data)) {
      const merged = copiesByName.get(name) || [];
      merged.push(...rows.map((row) => ({ ...row, document: lock.name })));
      copiesByName.set(name, merged);
    }
  }

  facts.push({ id: 'documents-read', label: 'Documents read', value: parsed.length });
  facts.push({ id: 'packages-seen', label: 'Distinct packages', value: copiesByName.size });
  if (lockfiles.length > 0) {
    facts.push({ id: 'lockfiles', label: 'Lockfiles', value: lockfiles.map((item) => item.name) });
  }
  if (manifests.length > 0) {
    facts.push({ id: 'manifests', label: 'Manifests', value: manifests.map((item) => item.name) });
  }
  if (profileDocs.length > 0) {
    facts.push({ id: 'profiles', label: 'Profile files', value: profileDocs.map((item) => item.name) });
  }

  // Risk: one package resolved to more than one version.
  const duplicates = [];
  for (const [name, rows] of copiesByName) {
    const versions = Array.from(new Set(rows.map((row) => row.version).filter((value) => value !== null)));
    if (versions.length > 1) {
      duplicates.push({
        name,
        versions: versions.sort(compareVersions),
        copies: rows.map((row) => ({ version: row.version, path: row.path, document: row.document })),
      });
    }
  }
  duplicates.sort((a, b) => a.name.localeCompare(b.name));
  for (const duplicate of duplicates) {
    risks.push({
      id: 'duplicate-package',
      severity: 'warn',
      subject: duplicate.name,
      message: 'resolved to ' + duplicate.versions.length + ' versions: ' + duplicate.versions.join(', '),
    });
  }

  // Risk: a declared range and the resolved version disagree.
  const mismatches = [];
  for (const manifest of manifests) {
    const declared = isRecord(manifest.data.dependencies) ? manifest.data.dependencies : {};
    for (const name of Object.keys(declared)) {
      const range = declared[name];
      const rows = copiesByName.get(name);
      if (!rows || rows.length === 0) continue;
      const resolved = rows[0].version;
      if (!hasText(resolved)) continue;
      if (typeof range === 'string' && /^[~^]?\d/.test(range)) {
        const floor = range.replace(/^[~^]/, '');
        if (compareVersions(resolved, floor) < 0) {
          mismatches.push({ name, declared: range, resolved, document: manifest.name });
          risks.push({
            id: 'version-mismatch',
            severity: 'warn',
            subject: name,
            message: 'declared ' + range + ' but resolved ' + resolved,
          });
        }
      }
    }
  }

  // Risk: a DSH plugin package missing a declaration DSH reads.
  const missingFields = [];
  const duplicateContributionRows = [];
  for (const manifest of manifests) {
    const bundle = readBundleFacts(manifest.data);
    const isPlugin = manifest.data.dsh !== undefined || manifest.data.dshGo !== undefined;
    if (!isPlugin) {
      unknowns.push({
        kind: 'not-a-dsh-package',
        document: manifest.name,
        message: 'declares neither dsh nor dshGo, so no DSH compatibility field is expected or checked',
      });
      continue;
    }
    const absent = [];
    if (bundle.bundlePatch === null) absent.push('dsh.bundle.patch');
    if (bundle.enginesDsh === null) absent.push('engines.dsh');
    if (absent.length > 0) {
      missingFields.push({ document: manifest.name, package: manifest.data.name, missing: absent });
      risks.push({
        id: 'missing-compatibility-field',
        severity: 'warn',
        subject: manifest.data.name,
        message: 'missing ' + absent.join(' and '),
      });
    }
    for (const row of repeatedContributionIds(bundle.contributes)) {
      duplicateContributionRows.push({ package: manifest.data.name, id: row.id, slots: row.slots });
      risks.push({
        id: 'duplicate-contribution-id',
        severity: 'warn',
        subject: manifest.data.name,
        message: 'contribution id ' + row.id + ' is declared in ' + row.slots.join(' and '),
      });
    }
  }

  facts.push({ id: 'duplicate-count', label: 'Packages with more than one version', value: duplicates.length });
  facts.push({ id: 'version-mismatch-count', label: 'Declared/resolved mismatches', value: mismatches.length });
  facts.push({ id: 'missing-field-count', label: 'Packages missing a DSH field', value: missingFields.length });
  facts.push({ id: 'duplicate-id-count', label: 'Repeated contribution ids', value: duplicateContributionRows.length });

  if (parsed.length === 0) {
    unknowns.push({
      kind: 'no-readable-data',
      document: null,
      message: list.length === 0 ? 'no file was supplied' : 'none of the supplied files could be read as JSON',
    });
  }

  return {
    report: {
      format: 'dafeiyu-manifest-audit/1',
      observedAt: at,
      evidence,
      facts,
      risks,
      unknowns,
      details: {
        duplicates,
        mismatches,
        missingFields,
        duplicateContributionRows,
        lockfiles: lockfiles.map((item) => item.name),
        manifests: manifests.map((item) => item.name),
      },
      counts: { documents: parsed.length, risks: risks.length, unknowns: unknowns.length },
    },
  };
}

/** Markdown export that keeps facts and risks in separate tables. */
export function reportToMarkdown(report) {
  const safe = isRecord(report) ? report : {};
  const facts = Array.isArray(safe.facts) ? safe.facts : [];
  const risks = Array.isArray(safe.risks) ? safe.risks : [];
  const unknowns = Array.isArray(safe.unknowns) ? safe.unknowns : [];
  const lines = [];
  lines.push('# Manifest audit');
  lines.push('');
  lines.push('Observed at ' + String(safe.observedAt ?? 'unknown') + '.');
  lines.push('');
  lines.push(
    'This report reads the files you selected. It does not install, execute or sandbox any plugin, and it does not measure run time or token usage.',
  );
  lines.push('');
  lines.push('## Facts');
  lines.push('');
  if (facts.length === 0) {
    lines.push('No fact was established.');
  } else {
    lines.push('| Fact | Value |');
    lines.push('| --- | --- |');
    for (const fact of facts) {
      const value = Array.isArray(fact.value) ? fact.value.join(', ') : String(fact.value ?? '\u2014');
      lines.push('| ' + String(fact.label ?? fact.id) + ' | ' + value + ' |');
    }
  }
  lines.push('');
  lines.push('## Risks');
  lines.push('');
  if (risks.length === 0) {
    lines.push('No risk was found in the files that were read.');
  } else {
    lines.push('| Risk | Subject | Detail |');
    lines.push('| --- | --- | --- |');
    for (const risk of risks) {
      lines.push(
        '| ' + String(risk.id) + ' | ' + String(risk.subject ?? '\u2014') + ' | ' + String(risk.message ?? '') + ' |',
      );
    }
  }
  lines.push('');
  lines.push('## Unknown');
  lines.push('');
  if (unknowns.length === 0) {
    lines.push('Every supplied file was read.');
  } else {
    for (const unknown of unknowns) {
      lines.push('- ' + String(unknown.kind) + ': ' + String(unknown.message));
    }
  }
  lines.push('');
  return lines.join('\n');
}
