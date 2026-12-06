const RECOMMENDED_INDEXES = Object.freeze([
  Object.freeze({
    id: 'dshopen',
    url: 'https://dshopen.org/index.json',
    title: 'dshopen Plugin Index',
    trustNote: 'The index publishes source-authored labels such as verified, trending, and downloads. These claims are not independently verified here and are not a local safety certification.',
  }),
  Object.freeze({
    id: 'dsh.so',
    url: 'https://cdn.dsh.so/market/top-rank.json',
    title: 'dsh.so Top Rank',
    trustNote: 'The index includes source-authored install-verified and risk-low labels. They are not independent local verification or a safety certification.',
  }),
  Object.freeze({
    id: 'awesome',
    url: 'https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json',
    title: 'Awesome DSH Plugin Catalog',
    trustNote: 'This is a curated catalog feed. Catalog inclusion is not a local verification of package contents or installation behavior.',
  }),
]);

const recommendationById = new Map(
  RECOMMENDED_INDEXES.map((index) => [index.id, index]),
);

function mergeIndexUrls(existing, selectedIds) {
  if (!Array.isArray(existing) || !Array.isArray(selectedIds)) {
    throw new TypeError('existing and selectedIds must be arrays');
  }

  const merged = [...existing];
  const knownUrls = new Set(existing);

  for (const id of selectedIds) {
    const index = recommendationById.get(id);
    if (index && !knownUrls.has(index.url)) {
      merged.push(index.url);
      knownUrls.add(index.url);
    }
  }

  return merged;
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function resolveTitle(title, fallback) {
  if (hasText(title)) return title.trim();
  if (!isRecord(title)) return fallback;

  for (const locale of ['zh-CN', 'zh', 'en', 'en-US']) {
    if (hasText(title[locale])) return title[locale].trim();
  }

  for (const value of Object.values(title)) {
    if (hasText(value)) return value.trim();
  }

  return fallback;
}

function isSafeRegistry(registry) {
  if (!hasText(registry)) return false;

  try {
    const url = new URL(registry);
    return (url.protocol === 'https:' || url.protocol === 'http:')
      && url.hostname.length > 0
      && url.username.length === 0
      && url.password.length === 0
      && url.hash.length === 0;
  } catch {
    return false;
  }
}

function sourceWarnings(entry) {
  const labels = entry?.metadata?.labels;
  if (!Array.isArray(labels)) return [];

  return [...new Set(labels)]
    .filter((label) => label === 'risk-pending' || label === 'install-unverified')
    .map((label) => 'warning: source label ' + label + ' is self-reported');
}

function assessInstall(entry, version, inspection) {
  const blocked = [];
  const unknown = [];
  const warnings = sourceWarnings(entry);
  const name = isRecord(entry) ? entry.name : undefined;
  const versionName = isRecord(version) ? version.version : undefined;
  const sourceType = isRecord(version) && isRecord(version.source)
    ? version.source.type
    : undefined;
  const installTarget = isRecord(version) && isRecord(version.install)
    ? version.install
    : undefined;
  const spec = installTarget?.spec;
  const compatibility = isRecord(version) && isRecord(version.compatibility)
    ? version.compatibility.compatible
    : undefined;
  const inspectionName = isRecord(inspection) ? inspection.name : undefined;
  const inspectionVersion = isRecord(inspection) ? inspection.version : undefined;
  const inspectionBundle = isRecord(inspection) ? inspection.bundle : undefined;
  const inspectionStatus = isRecord(inspection) ? inspection.status : undefined;

  if (!hasText(name)) unknown.push('entry.name is missing or invalid');
  if (!hasText(versionName)) unknown.push('version.version is missing or invalid');
  if (sourceType === undefined || sourceType === null || sourceType === '') {
    unknown.push('version.source.type is missing');
  } else if (sourceType !== 'npm') {
    blocked.push('unsupported install source type: ' + String(sourceType));
  }
  if (spec === undefined || spec === null || spec === '') {
    unknown.push('version.install.spec is missing');
  } else if (!hasText(spec)) {
    blocked.push('version.install.spec is invalid');
  }
  if (inspectionStatus === undefined || inspectionStatus === null || inspectionStatus === '') {
    unknown.push('inspection.status is missing');
  } else if (inspectionStatus !== 'accepted') {
    blocked.push('inspection.status is not accepted');
  }
  if (!hasText(inspectionName)) unknown.push('inspection.name is missing or invalid');
  if (!hasText(inspectionVersion)) unknown.push('inspection.version is missing or invalid');
  if (inspectionBundle === undefined || inspectionBundle === null) {
    unknown.push('inspection.bundle is missing');
  } else if (inspectionBundle !== true) {
    blocked.push('inspection did not confirm a bundle');
  }
  if (compatibility === undefined || compatibility === null) {
    unknown.push('version.compatibility.compatible is missing');
  } else if (compatibility !== true) {
    blocked.push('version is not confirmed compatible');
  }

  if (hasText(name) && hasText(inspectionName) && inspectionName !== name) {
    blocked.push('inspection.name does not match entry.name');
  }
  if (hasText(versionName) && hasText(inspectionVersion) && inspectionVersion !== versionName) {
    blocked.push('inspection.version does not match version.version');
  }
  if (hasText(name) && hasText(versionName) && hasText(spec)) {
    const expectedSpec = name + '@' + versionName;
    if (spec !== expectedSpec) {
      blocked.push('install spec is not the exact indexed npm name and version');
    }
  }

  const registry = installTarget?.registry;
  if (registry !== undefined && registry !== null && !isSafeRegistry(registry)) {
    blocked.push('install registry is invalid');
  }

  const reasons = [...blocked, ...unknown];
  if (blocked.length > 0) return { status: 'blocked', reasons };
  if (unknown.length > 0) return { status: 'unknown', reasons };

  const install = {
    spec,
    title: resolveTitle(entry.title, name),
    version: versionName,
  };
  if (hasText(registry)) install.registry = registry;

  return { status: 'ready', reasons, warnings, install };
}

function summarizeDuplicates(entriesBySource) {
  if (!Array.isArray(entriesBySource)) {
    throw new TypeError('entriesBySource must be an array of { url, entries } records');
  }

  const namesBySource = new Map();
  const knownSources = new Set();
  let entryCount = 0;

  for (const source of entriesBySource) {
    if (!isRecord(source) || !hasText(source.url) || !Array.isArray(source.entries)) {
      throw new TypeError('each source must have a URL and an entries array');
    }

    const url = source.url;
    knownSources.add(url);
    entryCount += source.entries.length;

    for (const entry of source.entries) {
      if (!isRecord(entry) || !hasText(entry.name)) continue;
      let sources = namesBySource.get(entry.name);
      if (!sources) {
        sources = new Set();
        namesBySource.set(entry.name, sources);
      }
      sources.add(url);
    }
  }

  const duplicates = [];
  for (const [name, sources] of namesBySource) {
    if (sources.size > 1) {
      duplicates.push({ name, sources: [...sources] });
    }
  }

  return {
    duplicates,
    coverage: {
      sourceCount: knownSources.size,
      entryCount,
      partial: true,
    },
  };
}

function findConflicts(bundles) {
  if (!Array.isArray(bundles)) {
    throw new TypeError('bundles must be an array');
  }

  const rowOwners = new Map();
  const moduleOwners = new Map();

  for (const bundle of bundles) {
    if (!isRecord(bundle) || !hasText(bundle.name) || !Array.isArray(bundle.rows)) continue;
    const localRows = new Set();
    const localModules = new Set();

    for (const row of bundle.rows) {
      if (!isRecord(row)) continue;
      if (hasText(row.rowId)) localRows.add(row.rowId);
      if (hasText(row.moduleName)) localModules.add(row.moduleName);
    }

    for (const rowId of localRows) {
      let owners = rowOwners.get(rowId);
      if (!owners) {
        owners = new Set();
        rowOwners.set(rowId, owners);
      }
      owners.add(bundle.name);
    }
    for (const moduleName of localModules) {
      let owners = moduleOwners.get(moduleName);
      if (!owners) {
        owners = new Set();
        moduleOwners.set(moduleName, owners);
      }
      owners.add(bundle.name);
    }
  }

  const findings = [];
  for (const [value, owners] of rowOwners) {
    if (owners.size > 1) findings.push({ kind: 'duplicate-row-id', value, bundles: [...owners] });
  }
  for (const [value, owners] of moduleOwners) {
    if (owners.size > 1) findings.push({ kind: 'duplicate-module-name', value, bundles: [...owners] });
  }

  return findings;
}

module.exports = {
  RECOMMENDED_INDEXES,
  assessInstall,
  findConflicts,
  mergeIndexUrls,
  summarizeDuplicates,
};
