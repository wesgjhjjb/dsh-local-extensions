window.__ModuleLoader__.load({
  id: "@local/dafeiyu-market-governance",
  factory(require) {
    const module = { exports: {} };
    const exports = module.exports;
    (function (require, module, exports) {
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// market-core.cjs
var require_market_core = __commonJS({
  "market-core.cjs"(exports, module2) {
    var RECOMMENDED_INDEXES2 = Object.freeze([
      Object.freeze({
        id: "dshopen",
        url: "https://dshopen.org/index.json",
        title: "dshopen Plugin Index",
        trustNote: "The index publishes source-authored labels such as verified, trending, and downloads. These claims are not independently verified here and are not a local safety certification."
      }),
      Object.freeze({
        id: "dsh.so",
        url: "https://cdn.dsh.so/market/top-rank.json",
        title: "dsh.so Top Rank",
        trustNote: "The index includes source-authored install-verified and risk-low labels. They are not independent local verification or a safety certification."
      }),
      Object.freeze({
        id: "awesome",
        url: "https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json",
        title: "Awesome DSH Plugin Catalog",
        trustNote: "This is a curated catalog feed. Catalog inclusion is not a local verification of package contents or installation behavior."
      })
    ]);
    var recommendationById = new Map(
      RECOMMENDED_INDEXES2.map((index) => [index.id, index])
    );
    function mergeIndexUrls2(existing, selectedIds) {
      if (!Array.isArray(existing) || !Array.isArray(selectedIds)) {
        throw new TypeError("existing and selectedIds must be arrays");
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
      return value !== null && typeof value === "object" && !Array.isArray(value);
    }
    function hasText(value) {
      return typeof value === "string" && value.trim().length > 0;
    }
    function resolveTitle(title, fallback) {
      if (hasText(title)) return title.trim();
      if (!isRecord(title)) return fallback;
      for (const locale of ["zh-CN", "zh", "en", "en-US"]) {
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
        return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.length > 0 && url.username.length === 0 && url.password.length === 0 && url.hash.length === 0;
      } catch {
        return false;
      }
    }
    function sourceWarnings(entry) {
      const labels = entry?.metadata?.labels;
      if (!Array.isArray(labels)) return [];
      return [...new Set(labels)].filter((label) => label === "risk-pending" || label === "install-unverified").map((label) => "warning: source label " + label + " is self-reported");
    }
    function assessInstall2(entry, version, inspection) {
      const blocked = [];
      const unknown = [];
      const warnings = sourceWarnings(entry);
      const name = isRecord(entry) ? entry.name : void 0;
      const versionName = isRecord(version) ? version.version : void 0;
      const sourceType = isRecord(version) && isRecord(version.source) ? version.source.type : void 0;
      const installTarget = isRecord(version) && isRecord(version.install) ? version.install : void 0;
      const spec = installTarget?.spec;
      const compatibility = isRecord(version) && isRecord(version.compatibility) ? version.compatibility.compatible : void 0;
      const inspectionName = isRecord(inspection) ? inspection.name : void 0;
      const inspectionVersion = isRecord(inspection) ? inspection.version : void 0;
      const inspectionBundle = isRecord(inspection) ? inspection.bundle : void 0;
      const inspectionStatus = isRecord(inspection) ? inspection.status : void 0;
      if (!hasText(name)) unknown.push("entry.name is missing or invalid");
      if (!hasText(versionName)) unknown.push("version.version is missing or invalid");
      if (sourceType === void 0 || sourceType === null || sourceType === "") {
        unknown.push("version.source.type is missing");
      } else if (sourceType !== "npm") {
        blocked.push("unsupported install source type: " + String(sourceType));
      }
      if (spec === void 0 || spec === null || spec === "") {
        unknown.push("version.install.spec is missing");
      } else if (!hasText(spec)) {
        blocked.push("version.install.spec is invalid");
      }
      if (inspectionStatus === void 0 || inspectionStatus === null || inspectionStatus === "") {
        unknown.push("inspection.status is missing");
      } else if (inspectionStatus !== "accepted") {
        blocked.push("inspection.status is not accepted");
      }
      if (!hasText(inspectionName)) unknown.push("inspection.name is missing or invalid");
      if (!hasText(inspectionVersion)) unknown.push("inspection.version is missing or invalid");
      if (inspectionBundle === void 0 || inspectionBundle === null) {
        unknown.push("inspection.bundle is missing");
      } else if (inspectionBundle !== true) {
        blocked.push("inspection did not confirm a bundle");
      }
      if (compatibility === void 0 || compatibility === null) {
        unknown.push("version.compatibility.compatible is missing");
      } else if (compatibility !== true) {
        blocked.push("version is not confirmed compatible");
      }
      if (hasText(name) && hasText(inspectionName) && inspectionName !== name) {
        blocked.push("inspection.name does not match entry.name");
      }
      if (hasText(versionName) && hasText(inspectionVersion) && inspectionVersion !== versionName) {
        blocked.push("inspection.version does not match version.version");
      }
      if (hasText(name) && hasText(versionName) && hasText(spec)) {
        const expectedSpec = name + "@" + versionName;
        if (spec !== expectedSpec) {
          blocked.push("install spec is not the exact indexed npm name and version");
        }
      }
      const registry = installTarget?.registry;
      if (registry !== void 0 && registry !== null && !isSafeRegistry(registry)) {
        blocked.push("install registry is invalid");
      }
      const reasons = [...blocked, ...unknown];
      if (blocked.length > 0) return { status: "blocked", reasons };
      if (unknown.length > 0) return { status: "unknown", reasons };
      const install = {
        spec,
        title: resolveTitle(entry.title, name),
        version: versionName
      };
      if (hasText(registry)) install.registry = registry;
      return { status: "ready", reasons, warnings, install };
    }
    function summarizeDuplicates2(entriesBySource) {
      if (!Array.isArray(entriesBySource)) {
        throw new TypeError("entriesBySource must be an array of { url, entries } records");
      }
      const namesBySource = /* @__PURE__ */ new Map();
      const knownSources = /* @__PURE__ */ new Set();
      let entryCount = 0;
      for (const source of entriesBySource) {
        if (!isRecord(source) || !hasText(source.url) || !Array.isArray(source.entries)) {
          throw new TypeError("each source must have a URL and an entries array");
        }
        const url = source.url;
        knownSources.add(url);
        entryCount += source.entries.length;
        for (const entry of source.entries) {
          if (!isRecord(entry) || !hasText(entry.name)) continue;
          let sources = namesBySource.get(entry.name);
          if (!sources) {
            sources = /* @__PURE__ */ new Set();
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
          partial: true
        }
      };
    }
    function findConflicts2(bundles) {
      if (!Array.isArray(bundles)) {
        throw new TypeError("bundles must be an array");
      }
      const rowOwners = /* @__PURE__ */ new Map();
      const moduleOwners = /* @__PURE__ */ new Map();
      for (const bundle of bundles) {
        if (!isRecord(bundle) || !hasText(bundle.name) || !Array.isArray(bundle.rows)) continue;
        const localRows = /* @__PURE__ */ new Set();
        const localModules = /* @__PURE__ */ new Set();
        for (const row of bundle.rows) {
          if (!isRecord(row)) continue;
          if (hasText(row.rowId)) localRows.add(row.rowId);
          if (hasText(row.moduleName)) localModules.add(row.moduleName);
        }
        for (const rowId of localRows) {
          let owners = rowOwners.get(rowId);
          if (!owners) {
            owners = /* @__PURE__ */ new Set();
            rowOwners.set(rowId, owners);
          }
          owners.add(bundle.name);
        }
        for (const moduleName of localModules) {
          let owners = moduleOwners.get(moduleName);
          if (!owners) {
            owners = /* @__PURE__ */ new Set();
            moduleOwners.set(moduleName, owners);
          }
          owners.add(bundle.name);
        }
      }
      const findings = [];
      for (const [value, owners] of rowOwners) {
        if (owners.size > 1) findings.push({ kind: "duplicate-row-id", value, bundles: [...owners] });
      }
      for (const [value, owners] of moduleOwners) {
        if (owners.size > 1) findings.push({ kind: "duplicate-module-name", value, bundles: [...owners] });
      }
      return findings;
    }
    module2.exports = {
      RECOMMENDED_INDEXES: RECOMMENDED_INDEXES2,
      assessInstall: assessInstall2,
      findConflicts: findConflicts2,
      mergeIndexUrls: mergeIndexUrls2,
      summarizeDuplicates: summarizeDuplicates2
    };
  }
});

// skill-audit-core.cjs
var require_skill_audit_core = __commonJS({
  "skill-audit-core.cjs"(exports, module2) {
    var DEFAULT_LIMITS = { maxFileBytes: 512 * 1024, maxFiles: 500, maxTotalBytes: 16 * 1024 * 1024 };
    var SCRIPT_EXTENSIONS = /* @__PURE__ */ new Set([".sh", ".bash", ".zsh", ".ps1", ".bat", ".cmd", ".py", ".js", ".cjs", ".mjs", ".ts", ".rb", ".pl", ".php"]);
    var DANGEROUS_PATTERNS = [
      { ruleId: "recursive-delete", title: "\u9012\u5F52\u5220\u9664\u64CD\u4F5C\u7EBF\u7D22", pattern: /\b(?:rm\s+(?:-[a-z]*r[a-z]*f[a-z]*|-[a-z]*f[a-z]*r[a-z]*|-[a-z]*r[a-z]*|--recursive)(?:\s+-f)?\s+|shutil\.rmtree\s*\(|(?:fs\.)?rm(?:Sync)?\s*\([^\n]{0,160}\brecursive\s*:\s*true|Remove-Item\b[^\n]{0,160}\s-Recurse\b)/i },
      { ruleId: "credential-read", title: "\u51ED\u636E\u8BFB\u53D6\u7EBF\u7D22", pattern: /(?:\b(?:cat|type|Get-Content|readFileSync|readFile|open|source)\b[^\n]{0,120}(?:\.env|\.ssh|id_rsa|id_ed25519|credentials|secrets?)|(?:\.env|\.ssh|id_rsa|id_ed25519|credentials|secrets?)[^\n]{0,120}\b(?:cat|type|Get-Content|readFileSync|readFile|open|source)\b|\bprocess\.env\.[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)\b)/i },
      { ruleId: "external-download", title: "\u5916\u8054\u4E0B\u8F7D\u6216\u8BF7\u6C42\u7EBF\u7D22", pattern: /\b(?:curl|wget|Invoke-WebRequest|Invoke-RestMethod)\b|\b(?:requests\.get|urllib\.request\.urlopen|fetch)\s*\(/i },
      { ruleId: "obfuscated-execution", title: "\u52A8\u6001\u6216\u6DF7\u6DC6\u6267\u884C\u7EBF\u7D22", pattern: /\b(?:eval|exec|Function|Invoke-Expression|IEX)\s*\(|\bbase64\s+(?:--decode|-d)\b[^\n]{0,120}(?:\|\s*(?:sh|bash|python|node)\b)?/i }
    ];
    var BACKTICK = String.fromCharCode(96);
    var FENCE_START = new RegExp("^ {0,3}(" + BACKTICK + "{3,}|~{3,})");
    function utf8ByteLength(text, stopAfter = Infinity) {
      let bytes = 0;
      for (let index = 0; index < text.length; index += 1) {
        const code = text.charCodeAt(index);
        if (code <= 127) bytes += 1;
        else if (code <= 2047) bytes += 2;
        else if (code >= 55296 && code <= 56319 && index + 1 < text.length) {
          const next = text.charCodeAt(index + 1);
          if (next >= 56320 && next <= 57343) {
            bytes += 4;
            index += 1;
          } else bytes += 3;
        } else bytes += 3;
        if (bytes > stopAfter) return bytes;
      }
      return bytes;
    }
    function normalizePath(path) {
      if (typeof path !== "string" || path.length === 0 || path.includes("\0")) return null;
      const value = path.replace(/\\/g, "/");
      if (value.startsWith("/") || /^[a-zA-Z]:/.test(value) || value.startsWith("//")) return null;
      const parts = [];
      for (const part of value.split("/")) {
        if (!part || part === ".") continue;
        if (part === "..") return null;
        parts.push(part);
      }
      return parts.join("/");
    }
    function isPlainRecord(value) {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const prototype = Object.getPrototypeOf(value);
      return prototype === Object.prototype || prototype === null;
    }
    function limitsFrom(options) {
      if (!isPlainRecord(options)) throw new TypeError("options must be a plain object");
      const limits = {};
      for (const [key, fallback] of Object.entries(DEFAULT_LIMITS)) {
        const value = options[key] ?? fallback;
        if (!Number.isSafeInteger(value) || value < 1) throw new TypeError(key + " must be a positive safe integer");
        limits[key] = Math.min(value, fallback);
      }
      for (const key of Object.keys(options)) {
        if (!Object.hasOwn(DEFAULT_LIMITS, key)) throw new TypeError("unsupported option: " + key);
      }
      return limits;
    }
    var SECRET_PATTERNS = [
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
      /\bBearer\s+[A-Za-z0-9_.~+\/=-]+/gi,
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
      /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
      /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
      /\bsk-[A-Za-z0-9_-]{16,}/g,
      /\bAKIA[0-9A-Z]{16}\b/g
    ];
    var ASSIGNED_SECRET = /((?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd)\s*[:=]\s*)(["'\x60]?)([^\s"'\x60,;]+)\2/gi;
    function redactSecrets(text) {
      let redacted = String(text);
      for (const pattern of SECRET_PATTERNS) redacted = redacted.replace(pattern, "[REDACTED]");
      return redacted.replace(ASSIGNED_SECRET, (match, prefix, quote) => prefix + quote + "[REDACTED]" + quote);
    }
    function addFinding(findings, ruleId, title, severity, path, line, excerpt, details = {}) {
      const safeDetails = {};
      for (const [key, value] of Object.entries(details)) safeDetails[key] = typeof value === "string" ? redactSecrets(value) : value;
      findings.push({ ruleId, title, severity, evidence: { path, line, excerpt: redactSecrets(String(excerpt)).slice(0, 240) }, ...safeDetails });
    }
    function maskInlineCode(line) {
      const characters = line.split("");
      for (let index = 0; index < line.length; ) {
        if (line[index] !== BACKTICK) {
          index += 1;
          continue;
        }
        let runEnd = index + 1;
        while (line[runEnd] === BACKTICK) runEnd += 1;
        const delimiterLength = runEnd - index;
        let searchAt = runEnd;
        let closingStart = -1;
        let closingEnd = -1;
        while (searchAt < line.length) {
          const candidate = line.indexOf(BACKTICK, searchAt);
          if (candidate < 0) break;
          let candidateEnd = candidate + 1;
          while (line[candidateEnd] === BACKTICK) candidateEnd += 1;
          if (candidateEnd - candidate === delimiterLength) {
            closingStart = candidate;
            closingEnd = candidateEnd;
            break;
          }
          searchAt = candidateEnd;
        }
        if (closingStart < 0) {
          index = runEnd;
          continue;
        }
        for (let maskAt = index; maskAt < closingEnd; maskAt += 1) characters[maskAt] = " ";
        index = closingEnd;
      }
      return characters.join("");
    }
    function maskMarkdown(source) {
      let fence = null;
      return source.split("\n").map((line) => {
        const marker = FENCE_START.exec(line);
        if (marker) {
          if (!fence) fence = { character: marker[1][0], length: marker[1].length };
          else if (marker[1][0] === fence.character && marker[1].length >= fence.length && !line.slice(marker[0].length).trim()) fence = null;
          return " ".repeat(line.length);
        }
        if (fence) return " ".repeat(line.length);
        return maskInlineCode(line);
      });
    }
    function yamlScalar(value) {
      let scalar = value.trim();
      if (!scalar) return { value: "", valid: true };
      if (scalar[0] === '"') {
        try {
          const parsed = JSON.parse(scalar);
          return typeof parsed === "string" ? { value: parsed, valid: true } : { value: "", valid: false };
        } catch {
          return { value: "", valid: false };
        }
      }
      if (scalar[0] === "'") {
        if (scalar.length < 2 || scalar.at(-1) !== "'") return { value: "", valid: false };
        return { value: scalar.slice(1, -1).replace(/''/g, "'"), valid: true };
      }
      scalar = scalar.replace(/\s+#.*$/, "").trim();
      if (/^(?:[!&*]|\[|\{|>|\|)/.test(scalar)) return { value: "", valid: false };
      const implicitScalar = /^(?:null|~|true|false|[-+]?(?:0|[1-9][0-9_]*)(?:\.[0-9_]*)?(?:[eE][-+]?[0-9_]+)?|[-+]?\.inf|\.nan|[0-9]{4}-[0-9]{2}-[0-9]{2})$/i;
      if (implicitScalar.test(scalar)) return { value: "", valid: false };
      return { value: scalar, valid: true };
    }
    function parseFrontmatter(text) {
      const lines = text.replace(/^\uFEFF/, "").split("\n");
      if (lines[0]?.trim() !== "---") return { fields: {}, fieldLines: {}, endLine: 0, valid: false };
      let end = -1;
      for (let index = 1; index < lines.length; index += 1) {
        if (/^(?:---|\.\.\.)\s*$/.test(lines[index])) {
          end = index;
          break;
        }
      }
      if (end < 0) return { fields: {}, fieldLines: {}, endLine: 0, valid: false };
      const fields = {};
      const fieldLines = {};
      let valid = true;
      for (let index = 1; index < end; index += 1) {
        const match = /^(name|description)\s*:\s*(.*)$/.exec(lines[index]);
        if (!match) continue;
        const key = match[1];
        if (Object.hasOwn(fields, key)) {
          valid = false;
          continue;
        }
        fieldLines[key] = index + 1;
        if (key === "description" && /^(?:[>|][+-]?)\s*(?:#.*)?$/.test(match[2])) {
          const folded = match[2].trim()[0] === ">";
          const block = [];
          while (index + 1 < end && (/^\s/.test(lines[index + 1]) || lines[index + 1] === "")) block.push(lines[++index].trim());
          fields.description = block.join(folded ? " " : "\n").trim();
          continue;
        }
        const parsed = yamlScalar(match[2]);
        if (!parsed.valid) valid = false;
        fields[key] = parsed.value;
      }
      return { fields, fieldLines, endLine: end + 1, valid };
    }
    function markdownLinks(text, skipLines = 0) {
      const links = [];
      const lines = maskMarkdown(text);
      const linkPattern = /!?\[[^\]\n]*\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+[^)]*)?\)/g;
      for (let index = skipLines; index < lines.length; index += 1) {
        for (const match of lines[index].matchAll(linkPattern)) links.push({ target: match[1].replace(/^<|>$/g, ""), line: index + 1, excerpt: match[0] });
      }
      return links;
    }
    function resolveRelative(sourcePath, target) {
      if (!target || target.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//") || target.startsWith("/")) return { kind: "external" };
      let decoded;
      try {
        decoded = decodeURIComponent(target.split(/[?#]/, 1)[0]);
      } catch {
        return { kind: "invalid" };
      }
      const parts = sourcePath.split("/");
      parts.pop();
      for (const part of decoded.replace(/\\/g, "/").split("/")) {
        if (!part || part === ".") continue;
        if (part === "..") {
          if (!parts.length) return { kind: "escape" };
          parts.pop();
        } else parts.push(part);
      }
      return { kind: "local", path: parts.join("/") };
    }
    function pathIsSelected(path, selectedPaths) {
      if (selectedPaths.has(path)) return true;
      const prefix = path ? path + "/" : "";
      for (const selected of selectedPaths) if (selected.startsWith(prefix)) return true;
      return false;
    }
    function auditSkillFiles2(files, options = {}) {
      if (!Array.isArray(files)) throw new TypeError("files must be an array of text records");
      const limits = limitsFrom(options);
      const findings = [];
      const skills = [];
      const selectedPaths = /* @__PURE__ */ new Set();
      const accepted = [];
      let status = "complete";
      let filesScanned = 0;
      let totalBytes = 0;
      const partial = (ruleId, title, path, excerpt) => {
        status = "partial";
        addFinding(findings, ruleId, title, "warning", path || "(selection)", 1, excerpt);
      };
      const fileCount = Math.min(files.length, limits.maxFiles);
      const selectionTruncated = files.length > fileCount;
      if (selectionTruncated) partial("file-count-limit", "\u9009\u62E9\u6587\u4EF6\u6570\u91CF\u8D85\u8FC7\u626B\u63CF\u4E0A\u9650", "(selection)", String(files.length - fileCount) + " \u4E2A\u6587\u4EF6\u672A\u626B\u63CF");
      for (let index = 0; index < fileCount; index += 1) {
        const file = files[index];
        if (!isPlainRecord(file) || typeof file.path !== "string" || typeof file.text !== "string" || !Number.isSafeInteger(file.size) || file.size < 0)
          throw new TypeError("each file must be a plain { path, size, text } record");
        const path = normalizePath(file.path);
        if (!path) {
          partial("invalid-path", "\u6587\u4EF6\u8DEF\u5F84\u4E0D\u662F\u5B89\u5168\u7684\u76F8\u5BF9\u8DEF\u5F84", file.path, "\u8BE5\u6587\u4EF6\u672A\u626B\u63CF");
          continue;
        }
        if (selectedPaths.has(path)) {
          partial("duplicate-path", "\u9009\u62E9\u4E2D\u5B58\u5728\u91CD\u590D\u6587\u4EF6\u8DEF\u5F84", path, "\u91CD\u590D\u8DEF\u5F84\u672A\u626B\u63CF");
          continue;
        }
        selectedPaths.add(path);
        const isSkillFile = path === "SKILL.md" || path.endsWith("/SKILL.md");
        if (file.size > limits.maxFileBytes) {
          status = "partial";
          if (isSkillFile) {
            skills.push({ directory: path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".", path, name: null, description: null });
            addFinding(findings, "skill-file-too-large", "SKILL.md \u8D85\u8FC7\u5355\u6587\u4EF6\u5927\u5C0F\u9650\u5236", "warning", path, 1, "\u6587\u4EF6\u672A\u8BFB\u53D6\u6216\u89E3\u6790");
          } else partial("file-size-limit", "\u5355\u6587\u4EF6\u8D85\u8FC7\u626B\u63CF\u5927\u5C0F\u4E0A\u9650", path, "\u6587\u4EF6\u672A\u626B\u63CF");
          continue;
        }
        const size = utf8ByteLength(file.text, limits.maxFileBytes);
        if (size > limits.maxFileBytes) {
          status = "partial";
          if (isSkillFile) {
            skills.push({ directory: path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".", path, name: null, description: null });
            addFinding(findings, "skill-file-too-large", "SKILL.md \u8D85\u8FC7\u5355\u6587\u4EF6\u5927\u5C0F\u9650\u5236", "warning", path, 1, "\u6587\u672C\u8D85\u8FC7\u9650\u5236\uFF0C\u672A\u89E3\u6790");
          } else partial("file-size-limit", "\u5355\u6587\u4EF6\u8D85\u8FC7\u626B\u63CF\u5927\u5C0F\u4E0A\u9650", path, "\u6587\u4EF6\u672A\u626B\u63CF");
          continue;
        }
        const accountedSize = Math.max(file.size, size);
        if (totalBytes + accountedSize > limits.maxTotalBytes) {
          partial("total-size-limit", "\u9009\u62E9\u6587\u672C\u603B\u91CF\u8D85\u8FC7\u626B\u63CF\u4E0A\u9650", path, "\u8BE5\u6587\u4EF6\u672A\u626B\u63CF");
          continue;
        }
        accepted.push({ path, text: file.text, size: accountedSize });
        totalBytes += accountedSize;
        filesScanned += 1;
      }
      const parsedSkills = [];
      for (const file of accepted) {
        if (file.path !== "SKILL.md" && !file.path.endsWith("/SKILL.md")) continue;
        const directory = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : ".";
        const frontmatter = parseFrontmatter(file.text);
        const skill = {
          directory,
          path: file.path,
          name: typeof frontmatter.fields.name === "string" && frontmatter.fields.name.trim() ? redactSecrets(frontmatter.fields.name.trim()) : null,
          description: typeof frontmatter.fields.description === "string" && frontmatter.fields.description.trim() ? redactSecrets(frontmatter.fields.description.trim()) : null
        };
        skills.push(skill);
        parsedSkills.push({ ...skill, frontmatter });
        if (!frontmatter.valid) addFinding(findings, "frontmatter-invalid", "SKILL.md frontmatter \u7F3A\u5931\u6216\u4E0D\u652F\u6301", "warning", file.path, 1, file.text.split("\n", 1)[0] || "(\u7A7A\u6587\u4EF6)");
        if (!file.text.trim()) addFinding(findings, "skill-file-empty", "SKILL.md \u4E3A\u7A7A", "warning", file.path, 1, "(\u7A7A\u6587\u4EF6)");
        if (!skill.name) addFinding(findings, "skill-name-missing", "\u7F3A\u5C11 Skill name", "warning", file.path, frontmatter.fieldLines.name || 1, "frontmatter \u672A\u63D0\u4F9B\u975E\u7A7A name");
        else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.name) || skill.name.length > 64)
          addFinding(findings, "skill-name-nonstandard", "Skill \u540D\u79F0\u4E0D\u7B26\u5408\u89C4\u8303", "warning", file.path, frontmatter.fieldLines.name || 1, "name: " + skill.name);
        if (!skill.description) addFinding(findings, "skill-description-missing", "\u7F3A\u5C11 Skill description", "warning", file.path, frontmatter.fieldLines.description || 1, "frontmatter \u672A\u63D0\u4F9B\u975E\u7A7A description");
      }
      const names = /* @__PURE__ */ new Map();
      for (const skill of parsedSkills) {
        if (!skill.name) continue;
        const previous = names.get(skill.name) ?? [];
        previous.push(skill);
        names.set(skill.name, previous);
      }
      for (const [name, duplicates] of names) {
        if (duplicates.length < 2) continue;
        for (const skill of duplicates) addFinding(findings, "skill-name-duplicate", "\u53D1\u73B0\u91CD\u590D Skill \u540D\u79F0", "warning", skill.path, skill.frontmatter.fieldLines.name || 1, "name: " + name, { name });
      }
      if (selectionTruncated && parsedSkills.length)
        addFinding(findings, "markdown-links-unverified", "\u6587\u4EF6\u9009\u62E9\u88AB\u622A\u65AD\uFF0C\u672C\u5730\u94FE\u63A5\u8986\u76D6\u672A\u9A8C\u8BC1", "warning", parsedSkills[0].path, 1, "\u6587\u4EF6\u6570\u8FBE\u5230\u4E0A\u9650\uFF0C\u672A\u626B\u63CF\u9879\u4E2D\u53EF\u80FD\u5305\u542B\u94FE\u63A5\u76EE\u6807\u3002");
      parsedSkills.sort((left, right) => right.directory.length - left.directory.length);
      for (const file of accepted) {
        const owner = parsedSkills.find((skill) => skill.directory === "." || file.path.startsWith(skill.directory + "/"));
        if (!owner) continue;
        if (/\.md$/i.test(file.path) && !selectionTruncated) {
          const skipLines = file.path === owner.path ? owner.frontmatter.endLine : 0;
          for (const link of markdownLinks(file.text, skipLines)) {
            const target = resolveRelative(file.path, link.target);
            if (target.kind === "external") continue;
            if (target.kind !== "local" || !pathIsSelected(target.path, selectedPaths))
              addFinding(findings, "markdown-link-missing", "Markdown \u76F8\u5BF9\u94FE\u63A5\u76EE\u6807\u4E0D\u5728\u6240\u9009\u6587\u4EF6\u4E2D", "warning", file.path, link.line, link.excerpt, { target: target.kind === "local" ? target.path : link.target });
          }
        }
        const extension = file.path.includes(".") ? file.path.slice(file.path.lastIndexOf(".")).toLowerCase() : "";
        const isSkillMarkdown = file.path === owner.path;
        if (!isSkillMarkdown && !SCRIPT_EXTENSIONS.has(extension)) continue;
        const sourceLines = file.text.split("\n");
        const visibleLines = /\.md$/i.test(file.path) ? maskMarkdown(file.text) : sourceLines;
        const firstBodyLine = isSkillMarkdown ? owner.frontmatter.endLine : 0;
        for (let index = firstBodyLine; index < visibleLines.length; index += 1) {
          for (const rule of DANGEROUS_PATTERNS) {
            if (rule.pattern.test(visibleLines[index]))
              addFinding(findings, rule.ruleId, rule.title, "warning", file.path, index + 1, sourceLines[index].trim());
          }
        }
      }
      return { status, filesScanned, totalBytes, skills, findings };
    }
    module2.exports = { auditSkillFiles: auditSkillFiles2 };
  }
});

// client-source.js
var client_source_exports = {};
__export(client_source_exports, {
  default: () => client_source_default
});
module.exports = __toCommonJS(client_source_exports);
var import_react = __toESM(require("react"), 1);

// locale/zh.json
var zh_default = {
  meta: {
    title: "\u5927\u80A5\u9C7C\u5E02\u573A\u7BA1\u5BB6",
    description: "\u6CBB\u7406 DSH \u63D2\u4EF6\u7D22\u5F15\u3001\u5B89\u88C5\u524D\u68C0\u67E5\u3001\u66F4\u65B0\u4E0E\u672C\u5730 Skill \u5BA1\u9605\u3002"
  },
  strings: {
    title: "\u5927\u80A5\u9C7C\u5E02\u573A\u7BA1\u5BB6",
    intro: "DSH \u63D2\u4EF6\u7D22\u5F15\u3001\u5B89\u88C5\u524D\u9A8C\u8D27\u3001\u66F4\u65B0\u6CBB\u7406\u4E0E\u672C\u5730 Skill \u5BA1\u9605\u3002",
    tabLabel: "\u5E02\u573A\u7BA1\u5BB6",
    tab_overview: "\u603B\u89C8",
    tab_market: "\u63D2\u4EF6\u5E02\u573A",
    tab_installed: "\u5DF2\u5B89\u88C5",
    tab_skills: "Skill \u5BA1\u9605",
    tab_gaps: "\u5BBF\u4E3B\u7F3A\u53E3",
    loading: "\u8BFB\u53D6\u4E2D\u2026",
    refresh: "\u5237\u65B0",
    managerUnavailable: "\u65E0\u6CD5\u8BFB\u53D6\u5F53\u524D Profile \u7684\u63D2\u4EF6\u7BA1\u7406\u5668",
    remoteUnavailable: "\u5F53\u524D Host Remote \u4E0D\u53EF\u7528",
    marketServiceMissing: "DSH \u81EA\u5B9A\u4E49\u7D22\u5F15\u670D\u52A1\u672A\u542F\u7528\u3002\u542F\u7528\u540E\u624D\u80FD\u6D4F\u89C8\u548C\u7BA1\u7406\u63D2\u4EF6\u7D22\u5F15\u3002",
    installIndexFeature: "\u5B89\u88C5 DSH \u81EA\u5B9A\u4E49\u7D22\u5F15\u529F\u80FD",
    enableIndexFeature: "\u542F\u7528 DSH \u81EA\u5B9A\u4E49\u7D22\u5F15\u529F\u80FD",
    marketManualHelp: "\u5728 DSH \u7684\u63D2\u4EF6\u7BA1\u7406\u4E2D\u542F\u7528\u53EF\u9009 bundle\uFF1A@deepseek-ai/dsh-experimental-plugin-market-bundle\u3002\u7136\u540E\u5237\u65B0\u9875\u9762\u3002",
    chooseSource: "\u9009\u62E9\u7D22\u5F15\u6765\u6E90",
    noSources: "\u8BF7\u5148\u9009\u62E9\u6216\u6DFB\u52A0\u4E00\u4E2A\u7D22\u5F15\u6765\u6E90\u3002",
    searchPlaceholder: "\u6309\u540D\u79F0\u3001\u7528\u9014\u6216\u4F5C\u8005\u641C\u7D22",
    allCategories: "\u5168\u90E8\u5206\u7C7B",
    search: "\u641C\u7D22",
    categoryCounts: "\u5206\u7C7B\u8BA1\u6570",
    compareSamples: "\u6BD4\u8F83\u5DF2\u8BFB\u6837\u672C",
    declaredItems: "\u5F53\u524D\u7B5B\u9009\u6761\u76EE\u6570",
    declaredCategories: "\u7D22\u5F15\u58F0\u660E\u5206\u7C7B\u6570",
    sourceFetchedAt: "\u7D22\u5F15\u8BFB\u53D6\u65F6\u95F4",
    entries: "\u63D2\u4EF6\u6761\u76EE",
    noEntries: "\u6CA1\u6709\u5339\u914D\u6761\u76EE",
    loadMore: "\u52A0\u8F7D\u66F4\u591A",
    sources: "\u5DF2\u914D\u7F6E\u6765\u6E90",
    addRecommended: "\u6DFB\u52A0\u63A8\u8350\u7D22\u5F15\u6E90",
    previewAdd: "\u9884\u89C8\u8FFD\u52A0",
    willConfigure: "\u8FFD\u52A0\u540E\u7D22\u5F15\u6765\u6E90\u603B\u6570",
    confirmAdd: "\u786E\u8BA4\u8FFD\u52A0\u6765\u6E90",
    cancel: "\u53D6\u6D88",
    sourcesSaved: "\u7D22\u5F15\u6765\u6E90\u5DF2\u66F4\u65B0\u3002\u5237\u65B0\u540E\u67E5\u770B\u3002",
    sampleDuplicates: "\u8DE8\u6765\u6E90\u540C\u540D\u5305\uFF08\u4EC5\u5DF2\u8BFB\u53D6\u6837\u672C\uFF09",
    sampleCoverage: "\u8986\u76D6\u8303\u56F4\uFF08\u6761\u76EE/\u6765\u6E90/\u5931\u8D25\u6765\u6E90\uFF09",
    noSampleDuplicates: "\u5DF2\u8BFB\u53D6\u6837\u672C\u4E2D\u6CA1\u6709\u8DE8\u6765\u6E90\u540C\u540D\u5305\u3002\u672A\u626B\u63CF\u7684\u9875\u9762\u4E0D\u5728\u7EDF\u8BA1\u5185\u3002",
    compatible: "Host \u517C\u5BB9",
    incompatible: "Host \u4E0D\u517C\u5BB9",
    unknown: "\u672A\u77E5",
    installed: "\u5B89\u88C5\u72B6\u6001",
    sourceNotSupported: "\u5F53\u524D\u4EC5\u5141\u8BB8\u7CBE\u786E npm \u5B89\u88C5\u6765\u6E90\u8FDB\u5165\u9A8C\u8D27\u3002",
    preflight: "\u8FD0\u884C Host \u9884\u68C0",
    noVersion: "\u8BE5\u6761\u76EE\u6CA1\u6709\u53EF\u68C0\u67E5\u7248\u672C\u3002",
    preflightResult: "\u5B89\u88C5\u524D\u68C0\u67E5\u7ED3\u679C",
    checking: "\u8C03\u7528 DSH Host \u68C0\u67E5\u5305\u540D\u3001\u7248\u672C\u548C Bundle \u58F0\u660E\u2026",
    preflightStatus: "\u68C0\u67E5\u72B6\u6001",
    ready: "\u53EF\u8FDB\u5165\u7528\u6237\u786E\u8BA4",
    blocked: "\u963B\u6B62\u5B89\u88C5",
    confirmInstall: "\u786E\u8BA4\u5E76\u6253\u5F00 DSH \u539F\u751F\u5B89\u88C5\u5BF9\u8BDD\u6846",
    installDialogOpened: "\u5DF2\u6253\u5F00\u539F\u751F\u5B89\u88C5\u5BF9\u8BDD\u6846\u3002",
    preflightLimit: "\u9884\u68C0\u4EC5\u6838\u5BF9 registry \u8FD4\u56DE\u7684\u5305\u540D\u3001\u7248\u672C\u3001Bundle \u58F0\u660E\u548C DSH \u517C\u5BB9\u5B57\u6BB5\uFF0C\u4E0D\u4E0B\u8F7D\u6216\u5BA1\u8BA1\u6E90\u4EE3\u7801\u3002\u6765\u6E90\u6807\u7B7E\u662F\u7B2C\u4E09\u65B9\u81EA\u62A5\uFF0C\u4E0D\u662F\u5B89\u5168\u8BA4\u8BC1\u3002",
    configuredSources: "\u914D\u7F6E\u7684\u6765\u6E90",
    installedBundles: "\u5DF2\u5B89\u88C5/\u542F\u7528 Bundle",
    installedRows: "\u5BBF\u4E3B\u63D2\u4EF6\u884C",
    exactConflicts: "\u53EF\u9A8C\u8BC1\u7684\u7CBE\u786E\u51B2\u7A81",
    whatSolved: "\u672C\u63D2\u4EF6\u5904\u7406\u7684\u95EE\u9898",
    featureDiscovery: "\u5B98\u65B9\u6CA1\u6709\u9ED8\u8BA4\u7D22\u5F15\u65F6\uFF0C\u63D0\u4F9B\u7ECF\u6838\u9A8C\u7684\u793E\u533A\u6765\u6E90\u5FEB\u6377\u8FFD\u52A0\u3002",
    preinstallChecks: "\u901A\u8FC7 Host \u68C0\u67E5\u5E76\u5C55\u793A\u6765\u6E90\u8BC1\u636E\u540E\u624D\u8FDB\u5165\u539F\u751F\u5B89\u88C5\u786E\u8BA4\u3002",
    compatibilityVisibility: "\u663E\u793A Host \u8FD4\u56DE\u7684\u517C\u5BB9\u4E0E\u5B89\u88C5\u72B6\u6001\u3002",
    localSkillReview: "\u5728\u6D4F\u89C8\u5668\u672C\u5730\u9759\u6001\u5BA1\u9605\u7528\u6237\u9009\u5165\u7684\u5DF2\u89E3\u538B Skill \u6587\u4EF6\u3002",
    inventoryAndConflicts: "\u6C47\u603B Profile \u63D2\u4EF6\u6E05\u5355\u5E76\u63D0\u793A\u7CBE\u786E\u91CD\u590D\u884C/\u6A21\u5757\u3002",
    limits: "\u5B89\u5168\u4E0E\u80FD\u529B\u8FB9\u754C",
    honestLimits: "\u7D22\u5F15\u6765\u6E90\u548C\u63D2\u4EF6\u4EE3\u7801\u4ECD\u9700\u7528\u6237\u4FE1\u4EFB\u3002\u672C\u63D2\u4EF6\u4E0D\u63D0\u4F9B OS \u6C99\u7BB1\u3001\u4EE3\u7801\u7B7E\u540D\u3001\u9694\u79BB\u5B89\u88C5\u6216\u4EFB\u610F\u65E7\u7248\u539F\u5B50\u56DE\u6EDA\u3002\u6CA1\u6709\u5BBF\u4E3B Remote \u7684\u80FD\u529B\u4F1A\u663E\u793A\u4E3A\u4E0D\u53EF\u7528\u3002",
    version: "\u7248\u672C",
    enabled: "\u5DF2\u542F\u7528",
    availability: "\u6587\u4EF6\u72B6\u6001",
    managerError: "\u5BBF\u4E3B\u9519\u8BEF",
    rows: "\u58F0\u660E\u63D2\u4EF6\u884C",
    checkVersions: "\u68C0\u67E5\u6B64 Bundle \u66F4\u65B0",
    notUpdatable: "\u8BE5 Bundle \u5F53\u524D\u4E0D\u652F\u6301 registry \u7248\u672C\u67E5\u8BE2\u3002",
    prerelease: "\u9884\u53D1\u5E03\u7248",
    stable: "\u6B63\u5F0F\u7248",
    deprecated: "\u5DF2\u5F03\u7528",
    prepareUpdate: "\u67E5\u770B\u5E76\u51C6\u5907\u66F4\u65B0",
    confirmUpdate: "\u786E\u8BA4\u66F4\u65B0",
    updateRecoveryWarning: "\u66F4\u65B0\u4F1A\u6539\u53D8\u5F53\u524D Profile\u3002Host \u5C1D\u8BD5\u5728\u5931\u8D25\u540E\u6062\u590D\u65E7\u7248\uFF0C\u4F46\u4E0D\u662F\u4EFB\u610F\u65E7\u7248\u539F\u5B50\u56DE\u6EDA\u3002\u8BF7\u5148\u5BFC\u51FA\u6E05\u5355\u6216\u4F7F\u7528\u7CFB\u7EDF\u7EA7\u5907\u4EFD\u3002",
    updateResult: "\u6700\u8FD1\u66F4\u65B0\u7ED3\u679C",
    exportInventory: "\u5BFC\u51FA\u5B89\u88C5\u6E05\u5355",
    snapshotNotBackup: "\u5BFC\u51FA\u7684 JSON \u4EC5\u7528\u4E8E\u5BA1\u8BA1\u548C\u91CD\u65B0\u5B89\u88C5\u53C2\u8003\uFF0C\u4E0D\u662F\u53EF\u76F4\u63A5\u6062\u590D\u7684 Profile \u5907\u4EFD\u3002",
    noExactConflicts: "Host \u8FD4\u56DE\u7684 Bundle \u884C\u4E2D\u672A\u53D1\u73B0\u91CD\u590D row id \u6216 moduleName\u3002",
    skillPrivacy: "\u6240\u9009\u6587\u4EF6\u53EA\u5728\u5F53\u524D\u6D4F\u89C8\u5668\u5185\u5206\u6790\uFF0C\u4E0D\u4E0A\u4F20\u5230 Host \u6216\u5916\u7F51\u3002\u8BF7\u53EA\u9009\u62E9\u4F60\u613F\u610F\u5BA1\u9605\u7684 Skill \u76EE\u5F55\u3002",
    chooseSkillDirectory: "\u9009\u62E9\u5DF2\u89E3\u538B Skill \u76EE\u5F55",
    skillLimits: "\u6700\u591A 500 \u4E2A\u6587\u4EF6\u3001\u5355\u6587\u4EF6 512 KiB\u3001\u603B\u6587\u672C 16 MiB\u3002\u4E8C\u8FDB\u5236\u548C\u4E0D\u652F\u6301\u7684\u6587\u4EF6\u7C7B\u578B\u4F1A\u8DF3\u8FC7\u3002",
    skillFileLimit: "\u6587\u4EF6\u6570\u91CF\u8D85\u8FC7\u9650\u5236\u3002",
    skillIndividualLimit: "\u5355\u6587\u4EF6\u8D85\u8FC7 512 KiB",
    skillTotalLimit: "\u603B\u6587\u672C\u8D85\u8FC7 16 MiB\u3002",
    scanningLocal: "\u5728\u672C\u5730\u5206\u6790\u6587\u4EF6\u2026",
    skillResults: "Skill \u9759\u6001\u5BA1\u9605\u7ED3\u679C",
    skillFilesScanned: "\u5DF2\u5206\u6790\u6587\u4EF6",
    skillFindings: "\u7EBF\u7D22\u6570",
    skillCoverage: "\u8986\u76D6\u72B6\u6001",
    networkRequests: "\u7F51\u7EDC\u8BF7\u6C42",
    executed: "\u6267\u884C\u5185\u5BB9",
    exportSkillReport: "\u5BFC\u51FA\u5BA1\u9605\u7ED3\u679C",
    finding: "\u98CE\u9669\u7EBF\u7D22",
    skillSources: "Skill \u5E02\u573A\u6765\u6E90",
    skillDirectoriesNotInstallable: "DSH \u5F53\u524D\u6CA1\u6709\u901A\u7528\u7684 Skill \u5305\u5B89\u88C5 Remote\u3002\u53EF\u4ECE\u76EE\u5F55\u4E0B\u8F7D\u540E\u89E3\u538B\u5BA1\u9605\uFF0C\u518D\u6309\u4F60\u7684\u6D3B\u52A8 Skill provider \u89C4\u5219\u4EBA\u5DE5\u653E\u5165\u5DF2\u6388\u6743\u76EE\u5F55\u3002",
    hostGaps: "\u9700\u8981 DSH Host \u652F\u6301\u7684\u7F3A\u53E3",
    gapPreSend: "\u53D1\u9001\u524D\u6B63\u6587 hook\uFF1A\u63D2\u4EF6\u9875\u65E0\u6CD5\u5728\u56DE\u590D\u6301\u4E45\u5316\u524D\u62E6\u622A\u6B63\u6587\u3002",
    gapGlobalHotkey: "\u7CFB\u7EDF\u7EA7\u5168\u5C40\u5FEB\u6377\u952E\uFF1A\u7F51\u9875\u63D2\u4EF6\u53EA\u80FD\u63A5\u6536\u9875\u9762\u5185\u4E8B\u4EF6\u3002",
    gapNewSession: "\u65B0\u4F1A\u8BDD\u5165\u53E3\u62E6\u622A\uFF1A\u5F53\u524D\u7F3A\u5C11\u516C\u5F00\u521B\u5EFA\u524D hook\u3002",
    gapSubagentModel: "Subagent \u521B\u5EFA\u524D\u9009\u6A21\uFF1A\u5F53\u524D Host \u4E0D\u5F00\u653E\u6240\u9700\u6269\u5C55\u70B9\u3002",
    gapTokenCost: "\u51C6\u786E\u7684\u63D2\u4EF6\u7EA7 Token \u8BA1\u91CF\uFF1AHost \u672A\u63D0\u4F9B\u6765\u6E90\u7EA7\u6CE8\u5165\u8BA1\u6570\u3002",
    gapRollback: "\u5B8C\u6574 Profile \u5FEB\u7167\u548C\u4EFB\u610F\u7248\u672C\u539F\u5B50\u56DE\u6EDA\uFF1A\u5F53\u524D Remote \u672A\u63D0\u4F9B\u3002",
    gapSandbox: "\u9694\u79BB\u5B89\u88C5\u3001\u6267\u884C\u548C\u52A8\u6001\u517C\u5BB9\u77E9\u9635\uFF1A\u9700\u8981\u5BBF\u4E3B/\u64CD\u4F5C\u7CFB\u7EDF\u80FD\u529B\u3002",
    installMarketFeatureConfirm: "\u5B89\u88C5 DSH \u5E02\u573A\u7D22\u5F15\u529F\u80FD\uFF1F",
    enableMarketFeatureConfirm: "\u542F\u7528 DSH \u5E02\u573A\u7D22\u5F15\u529F\u80FD\uFF1F",
    marketFeatureChange: "\u8FD9\u4F1A\u6539\u53D8\u5F53\u524D Profile \u7684 Bundle \u4F9D\u8D56\u6216\u542F\u7528\u72B6\u6001\uFF1B\u7EE7\u7EED\u540E\u7531 DSH \u539F\u751F\u5B89\u88C5/\u7BA1\u7406\u6D41\u7A0B\u5904\u7406\u3002",
    confirm: "\u786E\u8BA4",
    source_dshopen: "dshopen \u4E3B\u7D22\u5F15",
    "source_dsh.so": "dsh.so \u70ED\u95E8\u699C",
    source_awesome: "Awesome DSH Plugin \u7CBE\u9009\u76EE\u5F55",
    marketBundleEnabled: "\u5E02\u573A\u7D22\u5F15\u529F\u80FD\u5DF2\u542F\u7528\uFF0C\u5E94\u7528\u72B6\u6001",
    marketRestartHint: "DSH \u5DF2\u542F\u7528\u8BE5\u529F\u80FD\u3002\u82E5\u7D22\u5F15\u670D\u52A1\u4ECD\u672A\u51FA\u73B0\uFF0C\u8BF7\u91CD\u542F DSH \u540E\u5237\u65B0\u672C\u9875\u3002",
    kicker: "\u5927\u80A5\u9C7C\u5E02\u573A\u7BA1\u5BB6 \xB7 \u5E02\u573A\u6CBB\u7406",
    heroBody: "DSH \u6CA1\u6709\u9ED8\u8BA4\u63D2\u4EF6\u5E02\u573A\uFF0C\u5B98\u65B9\u7D22\u5F15\u8981\u81EA\u5DF1\u52A0\u3002\u8FD9\u91CC\u5E2E\u4F60\uFF1A\u6311\u53EF\u4FE1\u7D22\u5F15\u6E90 \u2192 \u88C5\u524D\u7528 Host \u6838\u4E00\u904D \u2192 \u7BA1\u597D\u5DF2\u88C5\u7684 \u2192 \u672C\u5730\u5BA1 Skill\u3002",
    nextEnableIndex: "\u4E0B\u4E00\u6B65\uFF1A\u542F\u7528 DSH \u81EA\u5B9A\u4E49\u7D22\u5F15\u670D\u52A1",
    nextAddIndex: "\u4E0B\u4E00\u6B65\uFF1A\u4ECE\u63A8\u8350\u6765\u6E90\u91CC\u6311\u4E00\u4E2A\u7D22\u5F15\uFF0C\u786E\u8BA4\u540E\u6DFB\u52A0",
    nextPreflight: "\u4E0B\u4E00\u6B65\uFF1A\u5728\u63D2\u4EF6\u5E02\u573A\u91CC\u9009\u4E00\u4E2A\u6761\u76EE\uFF0C\u8DD1 Host \u9884\u68C0",
    nextSkillReview: "\u4E0B\u4E00\u6B65\uFF1A\u9009\u4E00\u4E2A\u5DF2\u89E3\u538B Skill \u76EE\u5F55\u505A\u672C\u5730\u9759\u6001\u5BA1\u9605",
    nextCheckUpdates: "\u4E0B\u4E00\u6B65\uFF1A\u5728\u5DF2\u5B89\u88C5\u91CC\u68C0\u67E5\u53EF\u66F4\u65B0\u7248\u672C",
    jump_overview: "\u56DE\u5230\u603B\u89C8",
    jump_market: "\u53BB\u63D2\u4EF6\u5E02\u573A",
    jump_installed: "\u53BB\u5DF2\u5B89\u88C5",
    jump_skills: "\u53BB Skill \u5BA1\u9605",
    jump_gaps: "\u770B\u5BBF\u4E3B\u7F3A\u53E3",
    na_overview: "\u5B83\u89E3\u51B3\u4EC0\u4E48\u95EE\u9898\u3001\u5F53\u524D\u72B6\u6001\u5982\u4F55\uFF0C\u4EE5\u53CA\u5EFA\u8BAE\u7684\u4E0B\u4E00\u6B65",
    na_market: "\u6311\u7D22\u5F15\u6E90\u3001\u6D4F\u89C8\u63D2\u4EF6\u3001\u88C5\u524D\u7528 Host \u6838\u4E00\u904D\u5305\u540D/\u7248\u672C/\u517C\u5BB9\u6027",
    na_installed: "\u5DF2\u88C5 bundle \u6E05\u5355\u3001\u7CBE\u786E\u51B2\u7A81\u3001\u7248\u672C\u66F4\u65B0\u3001\u5BFC\u51FA\u5BA1\u8BA1\u6E05\u5355",
    na_skills: "\u5728\u6D4F\u89C8\u5668\u672C\u5730\u9759\u6001\u770B\u4E00\u4E2A\u5DF2\u89E3\u538B Skill\uFF1A\u5143\u6570\u636E\u3001\u574F\u94FE\u63A5\u3001\u5371\u9669\u547D\u4EE4\u7EBF\u7D22",
    na_gaps: "\u5F53\u524D DSH \u5BBF\u4E3B\u6CA1\u5F00\u653E\u3001\u63D2\u4EF6\u8865\u4E0D\u4E86\u7684\u80FD\u529B\uFF0C\u907F\u514D\u8BEF\u4EE5\u4E3A\u5DF2\u89E3\u51B3"
  }
};

// locale/en.json
var en_default = {
  meta: {
    title: "DaFeiyu market manager",
    description: "Govern DSH plugin indexes, preflight checks, updates, and local Skill reviews."
  },
  strings: {
    title: "DaFeiyu market manager",
    intro: "DSH plugin indexes, install preflight, updates, and local Skill review.",
    tabLabel: "Market manager",
    tab_overview: "Overview",
    tab_market: "Plugin market",
    tab_installed: "Installed",
    tab_skills: "Skill review",
    tab_gaps: "Host gaps",
    loading: "Loading\u2026",
    refresh: "Refresh",
    managerUnavailable: "Could not read the current Profile plugin manager",
    remoteUnavailable: "The current Host Remote is unavailable",
    marketServiceMissing: "The DSH custom index service is not enabled. Enable it before browsing or managing plugin indexes.",
    installIndexFeature: "Install DSH custom index support",
    enableIndexFeature: "Enable DSH custom index support",
    marketManualHelp: "Enable the optional bundle in DSH plugin management: @deepseek-ai/dsh-experimental-plugin-market-bundle. Then refresh.",
    chooseSource: "Choose an index source",
    noSources: "Choose or add an index source first.",
    searchPlaceholder: "Search by name, purpose, or author",
    allCategories: "All categories",
    search: "Search",
    categoryCounts: "Category counts",
    compareSamples: "Compare loaded samples",
    declaredItems: "Matching entries",
    declaredCategories: "Declared categories",
    sourceFetchedAt: "Index read time",
    entries: "Plugin entries",
    noEntries: "No matching entries",
    loadMore: "Load more",
    sources: "Configured sources",
    addRecommended: "Add recommended indexes",
    previewAdd: "Preview additions",
    willConfigure: "Total configured sources after addition",
    confirmAdd: "Confirm adding sources",
    cancel: "Cancel",
    sourcesSaved: "Index sources updated. Refresh to continue.",
    sampleDuplicates: "Same package across sources (loaded samples only)",
    sampleCoverage: "Coverage (entries / sources / failed sources)",
    noSampleDuplicates: "No cross-source duplicates in loaded samples. Unloaded pages are excluded.",
    compatible: "Host compatible",
    incompatible: "Host incompatible",
    unknown: "Unknown",
    installed: "Installation",
    sourceNotSupported: "Only exact npm sources can proceed to preflight in this release.",
    preflight: "Run Host preflight",
    noVersion: "This entry has no version to inspect.",
    preflightResult: "Install preflight",
    checking: "Asking DSH Host to check package, version, and bundle declaration\u2026",
    preflightStatus: "Status",
    ready: "Ready for user confirmation",
    blocked: "Blocked",
    confirmInstall: "Confirm and open DSH install dialog",
    installDialogOpened: "The native install dialog was opened.",
    preflightLimit: "Preflight checks registry package name, version, bundle declaration, and DSH compatibility. It does not download or audit source code. Index labels are self-reported, not a safety certification.",
    configuredSources: "Configured sources",
    installedBundles: "Installed/enabled bundles",
    installedRows: "Host plugin rows",
    exactConflicts: "Verifiable exact conflicts",
    whatSolved: "Problems this plugin addresses",
    featureDiscovery: "Add community sources when DSH has no default market index.",
    preinstallChecks: "Check package facts with Host before opening native install confirmation.",
    compatibilityVisibility: "Show compatibility and installation facts returned by Host.",
    localSkillReview: "Review user-selected, extracted Skill files locally in the browser.",
    inventoryAndConflicts: "Summarize Profile inventory and report exact duplicate rows/modules.",
    limits: "Security and capability limits",
    honestLimits: "Index claims and plugin code still require user judgment. This plugin does not provide an OS sandbox, code signatures, isolated installation, or atomic rollback to any prior version. Missing Host Remotes are reported as unavailable.",
    version: "Version",
    enabled: "Enabled",
    availability: "Files",
    managerError: "Host error",
    rows: "Declared plugin rows",
    checkVersions: "Check updates for this bundle",
    notUpdatable: "Registry version lookup is unavailable for this bundle.",
    prerelease: "Prerelease",
    stable: "Release",
    deprecated: "Deprecated",
    prepareUpdate: "Review update",
    confirmUpdate: "Confirm update",
    updateRecoveryWarning: "Updating changes the current Profile. Host may try to restore the previous version after failure, but this is not an atomic rollback to an arbitrary version. Export the inventory or use an OS-level backup first.",
    updateResult: "Latest update result",
    exportInventory: "Export inventory",
    snapshotNotBackup: "The exported JSON is an audit/reinstall reference, not a restorable Profile backup.",
    noExactConflicts: "Host bundle rows show no duplicate row id or moduleName.",
    skillPrivacy: "Selected files are analyzed in this browser only. They are not uploaded to the Host or the web. Select only a Skill directory you are willing to review.",
    chooseSkillDirectory: "Choose an extracted Skill directory",
    skillLimits: "Up to 500 files, 512 KiB per file, and 16 MiB total text. Binary and unsupported file types are skipped.",
    skillFileLimit: "File count exceeds the limit.",
    skillIndividualLimit: "File exceeds 512 KiB",
    skillTotalLimit: "Total text exceeds 16 MiB.",
    scanningLocal: "Analyzing files locally\u2026",
    skillResults: "Static Skill review results",
    skillFilesScanned: "Files scanned",
    skillFindings: "Findings",
    skillCoverage: "Coverage",
    networkRequests: "Network requests",
    executed: "Content executed",
    exportSkillReport: "Export review report",
    finding: "Finding",
    skillSources: "Skill directories",
    skillDirectoriesNotInstallable: "DSH currently has no general Skill package-install Remote. Download and extract from a catalog, review the files, then manually place them in a directory authorized by your active Skill provider.",
    hostGaps: "Gaps that require DSH Host support",
    gapPreSend: "Pre-send body hook: page plugins cannot intercept the response before persistence.",
    gapGlobalHotkey: "OS-level global shortcuts: a web plugin only receives events while its page is active.",
    gapNewSession: "New-session interception: there is no public pre-create hook in the current Host.",
    gapSubagentModel: "Subagent model selection: the required pre-create extension point is unavailable.",
    gapTokenCost: "Exact per-plugin token accounting: Host does not expose source-level injection counts.",
    gapRollback: "Full Profile snapshots and atomic rollback to arbitrary versions are not exposed by current Remotes.",
    gapSandbox: "Isolated installation, execution, and a dynamic compatibility matrix require Host/OS capabilities.",
    installMarketFeatureConfirm: "Install DSH market index support?",
    enableMarketFeatureConfirm: "Enable DSH market index support?",
    marketFeatureChange: "This changes the current Profile's bundle dependencies or enabled state. DSH's native installation/management flow handles the operation.",
    confirm: "Confirm",
    source_dshopen: "dshopen main index",
    "source_dsh.so": "dsh.so trending index",
    source_awesome: "Awesome DSH Plugin curated catalog",
    marketBundleEnabled: "Market index support enabled; application status",
    marketRestartHint: "DSH has enabled this feature. If the index service still does not appear, restart DSH and refresh this page.",
    kicker: "Market governance",
    heroBody: "DSH ships with no default market index. This page helps you add trustworthy sources, preflight packages with the Host before installing, govern what is installed, and review Skills locally.",
    nextEnableIndex: "Next: enable the DSH custom index service",
    nextAddIndex: "Next: pick a recommended index and confirm adding it",
    nextPreflight: "Next: open Plugin market, pick an entry, and run Host preflight",
    nextSkillReview: "Next: choose an extracted Skill directory for local review",
    nextCheckUpdates: "Next: check installed bundles for updates",
    jump_overview: "Go to overview",
    jump_market: "Open Plugin market",
    jump_installed: "Open Installed",
    jump_skills: "Open Skill review",
    jump_gaps: "See Host gaps",
    na_overview: "What it solves, current state, and the suggested next step",
    na_market: "Pick index sources, browse plugins, and verify package, version, and compatibility with the Host before installing",
    na_installed: "Installed bundles, exact conflicts, version updates, and audit export",
    na_skills: "Statically review an extracted Skill in the browser: metadata, broken links, risky commands",
    na_gaps: "Capabilities the current Host does not expose, so you do not assume they are solved"
  }
};

// client-source.js
var import_market_core = __toESM(require_market_core(), 1);
var import_skill_audit_core = __toESM(require_skill_audit_core(), 1);
var NS = "dafeiyuMarketGovernance";
var FEATURE_BUNDLE = "@deepseek-ai/dsh-experimental-plugin-market-bundle";
var PAGE_SIZE = 25;
var MAX_SKILL_FILE_BYTES = 512 * 1024;
var MAX_SKILL_TOTAL_BYTES = 16 * 1024 * 1024;
var TEXT_EXTENSIONS = /* @__PURE__ */ new Set([".md", ".txt", ".json", ".yaml", ".yml", ".js", ".mjs", ".cjs", ".ts", ".sh", ".ps1", ".py", ".toml"]);
var { RECOMMENDED_INDEXES, mergeIndexUrls, assessInstall, summarizeDuplicates, findConflicts } = import_market_core.default;
var { auditSkillFiles } = import_skill_audit_core.default;
var h = import_react.default.createElement;
var CSS = ".dmg{box-sizing:border-box;min-height:100%;padding:24px 28px 56px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:14px/1.55 system-ui,sans-serif}\n.dmg *{box-sizing:border-box}\n.dmg h1{font-size:23px;margin:0 0 4px}\n.dmg h3{font-size:15px;margin:12px 0 5px}\n.dmg p{margin:6px 0}\n.dmg ul{padding-left:20px}\n.dmg-muted{color:var(--dsw-alias-label-secondary)}\n.dmg-small{font-size:12px;color:var(--dsw-alias-label-secondary)}\n.dmg-toolbar,.dmg-tabs,.dmg-row-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}\n.dmg-tabs{border-bottom:1px solid var(--dsw-alias-border-l2);padding:6px 0 12px}\n.dmg button,.dmg input,.dmg select{font:inherit;color:inherit;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px 11px}\n.dmg button{cursor:pointer}\n.dmg button:hover{background:var(--dsw-alias-interactive-bg-hover)}\n.dmg button:disabled{opacity:.5;cursor:default}\n.dmg .dmg-primary{background:var(--dsw-alias-bg-module-platform);font-weight:600}\n.dmg :focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:2px}\n.dmg input[type=search]{min-width:190px;flex:1}\n.dmg-hero{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:18px 20px;margin:4px 0 14px;background:var(--dsw-alias-bg-module-platform);overflow-wrap:anywhere}.dmg-hero-kicker{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);margin:0 0 6px}.dmg-hero-body{font-size:16px;line-height:1.6;margin:0 0 12px}.dmg-hero-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.dmg-tab-hint{font-size:12px;color:var(--dsw-alias-label-secondary);margin:0 0 10px}.dmg-list{margin:0;padding-left:18px}.dmg-list li{margin:3px 0}.dmg-card{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:13px 15px;margin:10px 0;overflow-wrap:anywhere}\n.dmg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}\n.dmg-metric{font-size:21px;font-weight:650}\n.dmg-tag{display:inline-block;border:1px solid var(--dsw-alias-border-l2);border-radius:99px;padding:1px 8px;margin:2px 4px 2px 0;font-size:12px}\n.dmg-warning{border-inline-start:3px solid var(--dsw-alias-label-secondary);padding:8px 12px;margin:10px 0;background:var(--dsw-alias-bg-module-platform)}\n.dmg-error{border-inline-start:3px solid var(--dsw-alias-label-primary);padding:8px 12px;margin:10px 0}\n.dmg-row{padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l2);overflow-wrap:anywhere}\n.dmg-confirm{border:1px solid var(--dsw-alias-border-l2);padding:12px;border-radius:8px;margin:12px 0}\n.dmg-checks{display:grid;gap:7px}\n.dmg-checks label{display:flex;gap:7px;align-items:flex-start}\n.dmg code,.dmg pre{font:12px/1.5 ui-monospace,monospace;overflow-wrap:anywhere}\n.dmg pre{white-space:pre-wrap;background:var(--dsw-alias-bg-module-platform);padding:10px;border-radius:8px}\n.dmg a{color:inherit;text-decoration:underline;text-underline-offset:2px}\n@media (max-width:640px){.dmg{padding:16px}}";
function unwrap(answer) {
  if (!answer || answer.ok !== true) throw new Error(answer?.error?.message || "Host Remote request failed");
  return answer.value;
}
function textFor(ctx, value, fallback) {
  if (typeof value === "string") return value;
  if (value && typeof ctx.locale.resolveText === "function") return ctx.locale.resolveText(value);
  return fallback || "";
}
function errorText(error) {
  return error && typeof error.message === "string" ? error.message : String(error || "Unknown error");
}
function saveJson(filename, value) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1e3);
}
function recommendedLabel(id, t) {
  const row = RECOMMENDED_INDEXES.find((item) => item.id === id);
  return row ? t("source_" + id) : id;
}
var client_source_default = {
  inject: ["slots", "locale", "remote", "remote.pluginManager"],
  apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh: zh_default.strings, en: en_default.strings }));
    const t = ctx.locale.bind(NS);
    function MarketTab(owner) {
      const [tab, setTab] = import_react.default.useState("overview");
      const [busy, setBusy] = import_react.default.useState(false);
      const [error, setError] = import_react.default.useState("");
      const [notice, setNotice] = import_react.default.useState("");
      const [marketAvailable, setMarketAvailable] = import_react.default.useState(false);
      const [indexes, setIndexes] = import_react.default.useState([]);
      const [indexUrl, setIndexUrl] = import_react.default.useState("");
      const [listing, setListing] = import_react.default.useState(null);
      const [queryText, setQueryText] = import_react.default.useState("");
      const [category, setCategory] = import_react.default.useState("");
      const [categoryCounts, setCategoryCounts] = import_react.default.useState([]);
      const [sourceSelection, setSourceSelection] = import_react.default.useState([]);
      const [sourcePreview, setSourcePreview] = import_react.default.useState(null);
      const [duplicates, setDuplicates] = import_react.default.useState(null);
      const [candidate, setCandidate] = import_react.default.useState(null);
      const [inventory, setInventory] = import_react.default.useState([]);
      const [pluginRows, setPluginRows] = import_react.default.useState([]);
      const [conflicts, setConflicts] = import_react.default.useState([]);
      const [versionLists, setVersionLists] = import_react.default.useState({});
      const [pendingUpdate, setPendingUpdate] = import_react.default.useState(null);
      const [updateResult, setUpdateResult] = import_react.default.useState(null);
      const [marketBundle, setMarketBundle] = import_react.default.useState(null);
      const [pendingSetup, setPendingSetup] = import_react.default.useState(null);
      const [skillReport, setSkillReport] = import_react.default.useState(null);
      const [skillBusy, setSkillBusy] = import_react.default.useState(false);
      const namespace = (service) => {
        const scoped = typeof ctx.get === "function" ? ctx.get("remote." + service) : void 0;
        if (scoped) return scoped;
        return ctx.remote && ctx.remote[service];
      };
      const call = (service, method, ...args) => {
        const target = namespace(service);
        if (!target || typeof target[method] !== "function") return Promise.reject(new Error(t("remoteUnavailable")));
        return Promise.resolve().then(() => target[method](...args)).then(unwrap);
      };
      const refreshAll = async () => {
        setBusy(true);
        setError("");
        const [bundlesAnswer, pluginsAnswer, indexesAnswer] = await Promise.allSettled([
          call("pluginManager", "listBundles"),
          call("pluginManager", "listPlugins"),
          call("pluginMarket", "listIndexes")
        ]);
        if (bundlesAnswer.status === "fulfilled") {
          const all = bundlesAnswer.value;
          const present = all.filter((bundle) => bundle.installed || bundle.enabled);
          setInventory(all);
          setConflicts(findConflicts(present));
          setMarketBundle(all.find((bundle) => bundle.name === FEATURE_BUNDLE) || null);
        } else {
          setError(t("managerUnavailable") + ": " + errorText(bundlesAnswer.reason));
        }
        if (pluginsAnswer.status === "fulfilled") setPluginRows(pluginsAnswer.value);
        if (indexesAnswer.status === "fulfilled") {
          setIndexes(indexesAnswer.value);
          setMarketAvailable(true);
          if (!indexUrl && indexesAnswer.value.length) setIndexUrl(indexesAnswer.value[0].url);
        } else {
          setMarketAvailable(false);
          setError("");
          if (bundlesAnswer.status === "fulfilled") setMarketBundle(bundlesAnswer.value.find((bundle) => bundle.name === FEATURE_BUNDLE) || null);
        }
        setBusy(false);
      };
      import_react.default.useEffect(() => {
        let alive = true;
        const load = async () => {
          await refreshAll();
          if (!alive) return;
        };
        load().catch((e) => {
          if (alive) setError(errorText(e));
        });
        return () => {
          alive = false;
        };
      }, []);
      const loadPage = async (reset) => {
        if (!indexUrl) {
          setError(t("noSources"));
          return;
        }
        setBusy(true);
        setError("");
        try {
          const offset = reset || !listing ? 0 : listing.nextOffset;
          if (offset === null) return;
          const sort = { kind: "index" };
          const searchQuery = {
            ...queryText.trim() ? { text: queryText.trim() } : {},
            ...category ? { category } : {},
            sort,
            offset,
            limit: PAGE_SIZE,
            ...!reset && listing ? { fetchedAt: listing.fetchedAt } : {}
          };
          const page = await call("pluginMarket", "search", indexUrl, searchQuery);
          setListing((previous) => reset || !previous ? page : { ...page, entries: previous.entries.concat(page.entries) });
          setMarketAvailable(true);
          setCandidate(null);
          setError("");
        } catch (e) {
          setError(errorText(e));
        } finally {
          setBusy(false);
        }
      };
      import_react.default.useEffect(() => {
        if (marketAvailable && indexUrl) loadPage(true);
      }, [indexUrl, marketAvailable]);
      const appendRecommendations = async () => {
        const next = mergeIndexUrls(indexes.map((item) => item.url), sourceSelection);
        setSourcePreview(next);
      };
      const saveRecommendations = async () => {
        if (!sourcePreview) return;
        setBusy(true);
        setError("");
        try {
          await call("pluginMarket", "setIndexes", sourcePreview);
          setSourcePreview(null);
          setSourceSelection([]);
          setNotice(t("sourcesSaved"));
          await refreshAll();
        } catch (e) {
          setError(errorText(e));
        } finally {
          setBusy(false);
        }
      };
      const toggleSource = (id) => setSourceSelection((current) => current.includes(id) ? current.filter((value) => value !== id) : current.concat(id));
      const computeCategoryCounts = async () => {
        const metadata = listing?.metadata;
        if (!metadata || !indexUrl) return;
        const categories = Object.entries(metadata.categories || {}).slice(0, 40);
        setBusy(true);
        setError("");
        const results = [];
        for (let start = 0; start < categories.length; start += 4) {
          const group = categories.slice(start, start + 4);
          const answers = await Promise.allSettled(group.map(async ([id, declaration]) => {
            const page = await call("pluginMarket", "search", indexUrl, { category: id, sort: { kind: "index" }, offset: 0, limit: 1, fetchedAt: listing.fetchedAt });
            return { id, title: textFor(ctx, declaration.title, id), total: page.total };
          }));
          for (let i = 0; i < answers.length; i += 1) {
            const answer = answers[i];
            if (answer.status === "fulfilled") results.push(answer.value);
            else results.push({ id: group[i][0], title: group[i][0], error: errorText(answer.reason) });
          }
        }
        setCategoryCounts(results);
        setBusy(false);
      };
      const compareSamples = async () => {
        if (indexes.length < 2) {
          setDuplicates({ duplicates: [], coverage: { sourceCount: indexes.length, entryCount: 0, partial: true } });
          return;
        }
        setBusy(true);
        setError("");
        const sampledIndexes = indexes.slice(0, 8);
        const samples = await Promise.allSettled(sampledIndexes.map(async (source) => {
          const result = await call("pluginMarket", "search", source.url, { sort: { kind: "index" }, offset: 0, limit: PAGE_SIZE });
          return { url: source.url, entries: result.entries };
        }));
        const valid = samples.filter((result) => result.status === "fulfilled").map((result) => result.value);
        const summary = summarizeDuplicates(valid);
        summary.coverage.partial = true;
        summary.coverage.failedSources = samples.filter((result) => result.status === "rejected").length;
        summary.coverage.unsampledSources = indexes.length - sampledIndexes.length;
        setDuplicates(summary);
        setBusy(false);
      };
      const preflight = async (entry) => {
        const version = entry.versions.find((item) => item.version === entry.defaultVersion) || entry.versions[0];
        if (!version) {
          setError(t("noVersion"));
          return;
        }
        setBusy(true);
        setError("");
        setCandidate({ entry, version, checking: true, evaluation: null, inspection: null });
        try {
          const options = version.install.registry ? { registry: version.install.registry } : void 0;
          const inspection = await call("pluginManager", "inspect", version.install.spec, options);
          const evaluation = assessInstall(entry, version, inspection);
          setCandidate({ entry, version, checking: false, evaluation, inspection });
        } catch (e) {
          setCandidate({ entry, version, checking: false, evaluation: { status: "unknown", reasons: [errorText(e)] }, inspection: null });
        } finally {
          setBusy(false);
        }
      };
      const installCandidate = () => {
        if (!candidate || candidate.evaluation?.status !== "ready" || !candidate.evaluation.install) return;
        owner.install(candidate.evaluation.install);
        setCandidate(null);
        setNotice(t("installDialogOpened"));
      };
      const getVersions = async (bundle) => {
        setBusy(true);
        setError("");
        try {
          const result = await call("pluginManager", "listVersions", bundle.name);
          setVersionLists((current) => ({ ...current, [bundle.name]: result }));
        } catch (e) {
          setError(errorText(e));
        } finally {
          setBusy(false);
        }
      };
      const performUpdate = async () => {
        if (!pendingUpdate) return;
        setBusy(true);
        setError("");
        try {
          const result = await call("pluginManager", "updateBundle", pendingUpdate.bundle.name, pendingUpdate.version.version, { registry: pendingUpdate.list.registry });
          setUpdateResult({ name: pendingUpdate.bundle.name, value: result });
          setPendingUpdate(null);
          await refreshAll();
        } catch (e) {
          setError(errorText(e));
        } finally {
          setBusy(false);
        }
      };
      const exportInventory = () => saveJson("dsh-plugin-inventory-audit.json", {
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        purpose: "inventory snapshot for audit; not a restorable profile backup",
        bundles: inventory.filter((bundle) => bundle.installed || bundle.enabled).map((bundle) => ({
          name: bundle.name,
          version: bundle.version || null,
          enabled: bundle.enabled,
          installed: bundle.installed,
          availability: bundle.availability,
          error: bundle.error?.code || null,
          rows: (bundle.rows || []).map((row2) => ({ rowId: row2.rowId, moduleName: row2.moduleName, enabled: row2.enabled ?? null }))
        }))
      });
      const auditSelectedFiles = async (event) => {
        const chosen = Array.from(event.currentTarget.files || []).filter((file) => !String(file.webkitRelativePath || "").split("/").some((segment) => segment === "node_modules" || segment === ".git"));
        setSkillReport(null);
        if (!chosen.length) return;
        let totalBytes = 0;
        const candidates = [];
        for (const file of chosen) {
          const path = String(file.webkitRelativePath || file.name).replace(/\\/g, "/");
          if (path.startsWith("/") || /^[a-zA-Z]:/.test(path) || path.split("/").includes("..")) continue;
          const dot = path.lastIndexOf(".");
          const extension = dot >= 0 ? path.slice(dot).toLowerCase() : "";
          if (!TEXT_EXTENSIONS.has(extension)) continue;
          if (file.size > MAX_SKILL_FILE_BYTES) {
            setError(t("skillIndividualLimit") + ": " + path);
            return;
          }
          totalBytes += file.size;
          if (totalBytes > MAX_SKILL_TOTAL_BYTES) {
            setError(t("skillTotalLimit"));
            return;
          }
          candidates.push({ file, path });
        }
        setSkillBusy(true);
        setError("");
        try {
          const rows = [];
          for (const item of candidates) rows.push({ path: item.path, size: item.file.size, text: await item.file.text() });
          const report = auditSkillFiles(rows);
          setSkillReport({ ...report, inputFiles: chosen.length, textFiles: rows.length, networkRequests: 0, execution: false });
        } catch (e) {
          setError(errorText(e));
        } finally {
          setSkillBusy(false);
        }
      };
      const managerBundles = inventory.filter((bundle) => bundle.installed || bundle.enabled || bundle.error);
      const activeIndex = indexes.find((item) => item.url === indexUrl);
      const stats = listing ? { total: listing.total, categories: Object.keys(listing.metadata.categories || {}).length } : null;
      const marketSetup = () => {
        if (marketAvailable) return null;
        const bundle = marketBundle;
        const content2 = [];
        content2.push(h("p", { key: "p" }, t("marketServiceMissing")));
        if (bundle && bundle.optional && !bundle.enabled) {
          content2.push(button(t("enableIndexFeature"), () => setPendingSetup({ kind: "enable", bundle }), false, "dmg-primary", "enable-feature"));
        } else if (bundle && !bundle.optional && bundle.installTarget && !bundle.installed) {
          content2.push(h("p", { className: "dmg-small", key: "spec" }, bundle.installTarget.spec));
          content2.push(button(t("installIndexFeature"), () => setPendingSetup({ kind: "install", bundle }), false, "dmg-primary", "install-feature"));
        } else if (bundle && bundle.installed && !bundle.enabled) {
          content2.push(button(t("enableIndexFeature"), () => setPendingSetup({ kind: "enable", bundle }), false, "", "enable-feature"));
        } else {
          content2.push(h("p", { className: "dmg-small", key: "manual" }, bundle && bundle.enabled ? t("marketRestartHint") : t("marketManualHelp")));
        }
        return h("div", { className: "dmg-warning", role: "status" }, content2);
      };
      const button = (label, action, disabled, className, key) => h("button", { type: "button", onClick: action, disabled: !!disabled, className: className || "", key }, label);
      const card = (title, children, key) => h("section", { className: "dmg-card", key }, h("h3", null, title), children);
      const tag = (text, key) => h("span", { className: "dmg-tag", key }, text);
      const row = (title, body, key) => h("div", { className: "dmg-row", key }, h("strong", null, title), h("div", null, body));
      const sourceName = (index) => textFor(ctx, index.title, index.url);
      const renderIndexView = () => {
        const categories = Object.entries(listing?.metadata.categories || {});
        return h(
          import_react.default.Fragment,
          null,
          marketSetup(),
          h(
            "div",
            { className: "dmg-toolbar" },
            h(
              "select",
              { value: indexUrl, onChange: (event) => {
                setIndexUrl(event.target.value);
                setListing(null);
                setCategory("");
                setCategoryCounts([]);
              } },
              h("option", { value: "" }, t("chooseSource")),
              ...indexes.map((index) => h("option", { value: index.url, key: index.url }, sourceName(index)))
            ),
            h("input", { type: "search", value: queryText, placeholder: t("searchPlaceholder"), onChange: (event) => setQueryText(event.target.value) }),
            h(
              "select",
              { value: category, onChange: (event) => setCategory(event.target.value) },
              h("option", { value: "" }, t("allCategories")),
              ...categories.map(([id, item]) => h("option", { value: id, key: id }, textFor(ctx, item.title, id)))
            ),
            button(t("search"), () => loadPage(true), busy || !marketAvailable, "dmg-primary", "search"),
            button(t("categoryCounts"), computeCategoryCounts, busy || !listing, "", "counts"),
            button(t("compareSamples"), compareSamples, busy || indexes.length < 2, "", "compare")
          ),
          listing ? h(
            "div",
            { className: "dmg-grid" },
            card(t("declaredItems"), h("div", { className: "dmg-metric" }, String(listing.total)), "total"),
            card(t("declaredCategories"), h("div", { className: "dmg-metric" }, String(categories.length)), "categories"),
            card(t("sourceFetchedAt"), h("div", { className: "dmg-small" }, new Date(listing.fetchedAt).toLocaleString()), "fetched")
          ) : null,
          categoryCounts.length ? card(t("categoryCounts"), h("div", null, ...categoryCounts.map((item) => row(item.title, item.error || item.total + " " + t("entries"), item.id))), "cat-counts") : null,
          duplicates ? card(t("sampleDuplicates"), h(
            import_react.default.Fragment,
            null,
            h("p", { className: "dmg-small" }, t("sampleCoverage") + ": " + duplicates.coverage.entryCount + " / " + duplicates.coverage.sourceCount + " / " + duplicates.coverage.failedSources + " / " + duplicates.coverage.unsampledSources),
            duplicates.duplicates.length ? duplicates.duplicates.slice(0, 50).map((item) => row(item.name, item.sources.join(", "), item.name)) : h("p", null, t("noSampleDuplicates"))
          ), "duplicates") : null,
          listing?.entries?.length ? card(t("entries"), h("div", null, ...listing.entries.map((entry) => {
            const version = entry.versions.find((item) => item.version === entry.defaultVersion) || entry.versions[0];
            const labels = entry.metadata.labels || [];
            const compatible = version?.compatibility?.compatible;
            return h(
              "article",
              { className: "dmg-row", key: entry.name },
              h("strong", null, textFor(ctx, entry.title, entry.name)),
              h("div", { className: "dmg-small" }, entry.name + " \xB7 " + (entry.author || t("unknown")) + (version ? " \xB7 " + version.version : "")),
              h("p", null, textFor(ctx, entry.description, "")),
              h(
                "div",
                null,
                tag(compatible === true ? t("compatible") : compatible === false ? t("incompatible") : t("unknown"), "compat"),
                tag(t("installed") + ": " + entry.installation.status + (entry.installation.installedVersion ? " " + entry.installation.installedVersion : ""), "installed"),
                ...labels.slice(0, 6).map((label) => tag(label, label))
              ),
              h("div", { className: "dmg-small" }, version?.source?.type === "npm" ? entry.name + "@" + version.version + (version.source.registry ? " \xB7 " + version.source.registry : "") : t("sourceNotSupported")),
              button(t("preflight"), () => preflight(entry), busy || !version, "", "preflight")
            );
          }))) : listing ? h("p", { className: "dmg-muted" }, t("noEntries")) : null,
          listing?.nextOffset !== null && listing ? button(t("loadMore"), () => loadPage(false), busy, "", "more") : null,
          candidate ? card(t("preflightResult"), h(
            import_react.default.Fragment,
            null,
            h("p", null, candidate.entry.name + "@" + candidate.version.version),
            candidate.checking ? h("p", { role: "status" }, t("checking")) : null,
            candidate.evaluation ? h("p", { className: candidate.evaluation.status === "ready" ? "dmg-status" : "dmg-warning", role: "status" }, t("preflightStatus") + ": " + t(candidate.evaluation.status) + (candidate.evaluation.reasons.length ? " \u2014 " + candidate.evaluation.reasons.join("; ") : "")) : null,
            h("p", { className: "dmg-small" }, t("preflightLimit")),
            candidate.evaluation?.status === "ready" ? button(t("confirmInstall"), installCandidate, busy, "dmg-primary", "confirm-install") : null,
            button(t("cancel"), () => setCandidate(null), false, "", "cancel-preflight")
          ), "preflight") : null,
          indexes.length ? card(t("sources"), h("div", null, ...indexes.map((index) => row(sourceName(index), index.url + (index.error ? " \xB7 " + index.error : ""), index.url))), "sources") : null,
          card(t("addRecommended"), h(
            import_react.default.Fragment,
            null,
            h("div", { className: "dmg-checks" }, ...RECOMMENDED_INDEXES.map((source) => h(
              "label",
              { key: source.id },
              h("input", { type: "checkbox", checked: sourceSelection.includes(source.id), onChange: () => toggleSource(source.id) }),
              h("span", null, recommendedLabel(source.id, t) + " \u2014 " + source.url + " \xB7 " + source.trustNote)
            ))),
            h("div", { className: "dmg-row-actions" }, button(t("previewAdd"), appendRecommendations, !sourceSelection.length || busy, "", "preview-add")),
            sourcePreview ? h(
              import_react.default.Fragment,
              null,
              h("p", { className: "dmg-small" }, t("willConfigure") + ": " + sourcePreview.length),
              h("div", { className: "dmg-row-actions" }, button(t("confirmAdd"), saveRecommendations, busy, "dmg-primary", "confirm-add"), button(t("cancel"), () => setSourcePreview(null), false, "", "cancel-add"))
            ) : null
          ), "add-sources")
        );
      };
      const nextStep = () => {
        if (!marketAvailable) return { tab: "market", hint: t("nextEnableIndex") };
        if (!indexes.length) return { tab: "market", hint: t("nextAddIndex") };
        if (!candidate) return { tab: "market", hint: t("nextPreflight") };
        if (!skillReport) return { tab: "skills", hint: t("nextSkillReview") };
        return { tab: "installed", hint: t("nextCheckUpdates") };
      };
      const renderOverview = () => {
        const step = nextStep();
        return h(
          import_react.default.Fragment,
          null,
          h(
            "div",
            { className: "dmg-hero" },
            h("p", { className: "dmg-hero-kicker" }, t("kicker")),
            h("p", { className: "dmg-hero-body" }, t("heroBody")),
            h(
              "div",
              { className: "dmg-hero-actions" },
              button(t("jump_" + step.tab) + " \u2192", () => setTab(step.tab), busy, "dmg-primary", "hero-jump"),
              h("span", { className: "dmg-small" }, step.hint)
            )
          ),
          marketSetup(),
          h(
            "div",
            { className: "dmg-grid" },
            card(t("configuredSources"), h("div", { className: "dmg-metric" }, String(indexes.length)), "overview-indexes"),
            card(t("installedBundles"), h("div", { className: "dmg-metric" }, String(managerBundles.length)), "overview-bundles"),
            card(t("installedRows"), h("div", { className: "dmg-metric" }, String(pluginRows.length)), "overview-rows"),
            card(t("exactConflicts"), h("div", { className: "dmg-metric" }, String(conflicts.length)), "overview-conflicts")
          ),
          card(t("whatSolved"), h("ul", { className: "dmg-list" }, ...["featureDiscovery", "preinstallChecks", "compatibilityVisibility", "localSkillReview", "inventoryAndConflicts"].map((key) => h("li", { key }, t(key)))), "solved"),
          card(t("limits"), h("p", null, t("honestLimits")), "limits")
        );
      };
      const renderInstalled = () => h(
        import_react.default.Fragment,
        null,
        h("div", { className: "dmg-toolbar" }, button(t("refresh"), refreshAll, busy, "", "refresh"), button(t("exportInventory"), exportInventory, false, "", "export")),
        h("p", { className: "dmg-small" }, t("snapshotNotBackup")),
        conflicts.length ? card(t("exactConflicts"), h("div", null, ...conflicts.map((item, index) => row(item.kind + ": " + item.value, item.bundles.join(", "), index))), "conflicts") : card(t("exactConflicts"), h("p", null, t("noExactConflicts")), "no-conflicts"),
        ...managerBundles.map((bundle) => {
          const versions = versionLists[bundle.name];
          const available = versions && versions.status === "listed" ? versions.versions : [];
          return card(bundle.name, h(
            import_react.default.Fragment,
            null,
            h("p", { className: "dmg-small" }, t("version") + ": " + (bundle.version || t("unknown")) + " \xB7 " + t("enabled") + ": " + String(bundle.enabled) + " \xB7 " + t("availability") + ": " + bundle.availability),
            bundle.error ? h("p", { className: "dmg-warning" }, t("managerError") + ": " + (bundle.error.code || "unknown")) : null,
            h("p", { className: "dmg-small" }, t("rows") + ": " + (bundle.rows || []).map((item) => item.moduleName).join(", ")),
            bundle.updatable ? button(t("checkVersions"), () => getVersions(bundle), busy, "", "versions") : h("p", { className: "dmg-small" }, t("notUpdatable")),
            versions?.status === "refused" ? h("p", { className: "dmg-warning" }, versions.problem + ": " + versions.reason) : null,
            available.map((version) => h(
              "div",
              { className: "dmg-row", key: version.version },
              h("strong", null, version.version),
              h("span", { className: "dmg-small" }, " \xB7 " + (version.prerelease ? t("prerelease") : t("stable")) + (version.incompatible ? " \xB7 " + t("incompatible") : "")),
              version.deprecated ? h("p", { className: "dmg-warning" }, t("deprecated") + ": " + version.deprecated) : null,
              button(t("prepareUpdate"), () => setPendingUpdate({ bundle, version, list: versions }), busy || !!version.incompatible || version.prerelease, "", "update-" + version.version)
            ))
          ), bundle.name);
        }),
        pendingUpdate ? card(t("confirmUpdate"), h(
          import_react.default.Fragment,
          null,
          h("p", null, pendingUpdate.bundle.name + " \u2192 " + pendingUpdate.version.version),
          h("p", { className: "dmg-warning" }, t("updateRecoveryWarning")),
          h("div", { className: "dmg-row-actions" }, button(t("confirmUpdate"), performUpdate, busy, "dmg-primary", "confirm-update"), button(t("cancel"), () => setPendingUpdate(null), false, "", "cancel-update"))
        ), "pending-update") : null,
        updateResult ? card(t("updateResult"), h("pre", null, JSON.stringify(updateResult, null, 2)), "update-result") : null
      );
      const renderSkills = () => h(
        import_react.default.Fragment,
        null,
        h("p", { className: "dmg-muted" }, t("skillPrivacy")),
        h("div", { className: "dmg-file" }, h("input", { type: "file", multiple: true, webkitdirectory: "", onChange: auditSelectedFiles, disabled: skillBusy, "aria-label": t("chooseSkillDirectory") })),
        h("p", { className: "dmg-small" }, t("skillLimits")),
        skillBusy ? h("p", { role: "status" }, t("scanningLocal")) : null,
        skillReport ? card(t("skillResults"), h(
          import_react.default.Fragment,
          null,
          h("p", null, t("skillFilesScanned") + ": " + skillReport.filesScanned + " \xB7 " + t("skillFindings") + ": " + skillReport.findings.length),
          h("p", { className: "dmg-small" }, t("skillCoverage") + ": " + skillReport.status + " \xB7 " + t("networkRequests") + ": 0 \xB7 " + t("executed") + ": no"),
          button(t("exportSkillReport"), () => saveJson("dsh-skill-static-review.json", skillReport), false, "", "skill-export"),
          skillReport.skills.map((skill, index) => row(skill.name || skill.path, (skill.description || "") + " \xB7 " + skill.path, "skill-" + index)),
          skillReport.findings.slice(0, 100).map((finding, index) => {
            const where = finding.evidence || {};
            const location = (where.path || finding.path || "") + (where.line ? ":" + where.line : "");
            const detail = (finding.severity || "") + (location ? " \xB7 " + location : "") + (where.excerpt ? " \xB7 " + where.excerpt : "");
            return row(finding.title || finding.ruleId || t("finding"), detail, "finding-" + index);
          })
        ), "skill-result") : null,
        card(t("skillSources"), h(
          import_react.default.Fragment,
          null,
          h("p", null, t("skillDirectoriesNotInstallable")),
          h("p", null, h("a", { href: "https://skills.sh", target: "_blank", rel: "noopener noreferrer" }, "skills.sh"), " \xB7 ", h("a", { href: "https://clawhub.ai", target: "_blank", rel: "noopener noreferrer" }, "ClawHub"))
        ), "skillsources")
      );
      const renderGaps = () => card(t("hostGaps"), h(
        "ul",
        null,
        h("li", null, t("gapPreSend")),
        h("li", null, t("gapGlobalHotkey")),
        h("li", null, t("gapNewSession")),
        h("li", null, t("gapSubagentModel")),
        h("li", null, t("gapTokenCost")),
        h("li", null, t("gapRollback")),
        h("li", null, t("gapSandbox"))
      ), "host-gaps");
      const confirmSetup = async () => {
        if (!pendingSetup) return;
        const current = pendingSetup;
        setPendingSetup(null);
        if (current.kind === "install") {
          owner.install({ spec: current.bundle.installTarget.spec, title: textFor(ctx, current.bundle.meta?.title, current.bundle.name), version: current.bundle.installTarget.version });
          return;
        }
        setBusy(true);
        setError("");
        try {
          const result = await call("pluginManager", "setBundleEnabled", FEATURE_BUNDLE, true);
          setNotice(t("marketBundleEnabled") + ": " + result.application);
          await refreshAll();
        } catch (e) {
          setError(errorText(e));
        } finally {
          setBusy(false);
        }
      };
      const content = tab === "overview" ? renderOverview() : tab === "market" ? renderIndexView() : tab === "installed" ? renderInstalled() : tab === "skills" ? renderSkills() : renderGaps();
      return h(
        "div",
        { className: "dmg" },
        h("style", null, CSS),
        h(
          "header",
          null,
          h("h1", null, t("title")),
          h("p", { className: "dmg-muted" }, t("intro")),
          h("div", { className: "dmg-toolbar" }, button(t("refresh"), refreshAll, busy, "", "refresh-top"), h("span", { className: "dmg-small", role: "status", "aria-live": "polite" }, busy ? t("loading") : notice))
        ),
        error ? h("p", { className: "dmg-error", role: "alert" }, error) : null,
        h("nav", { className: "dmg-tabs", "aria-label": t("title") }, ...["overview", "market", "installed", "skills", "gaps"].map((name) => h("button", {
          type: "button",
          key: name,
          onClick: () => setTab(name),
          className: tab === name ? "dmg-primary" : "",
          "aria-current": tab === name ? "page" : void 0,
          title: t("na_" + name)
        }, t("tab_" + name)))),
        h("p", { className: "dmg-tab-hint" }, t("na_" + tab)),
        pendingSetup ? h(
          "section",
          { className: "dmg-confirm", role: "alert" },
          h("strong", null, pendingSetup.kind === "install" ? t("installMarketFeatureConfirm") : t("enableMarketFeatureConfirm")),
          h("p", null, t("marketFeatureChange")),
          h("div", { className: "dmg-row-actions" }, button(t("confirm"), confirmSetup, busy, "dmg-primary", "confirm-setup"), button(t("cancel"), () => setPendingSetup(null), false, "", "cancel-setup"))
        ) : null,
        content
      );
    }
    ctx.slots.inject("plugins.tab", () => ctx.slots.register({
      name: "plugins.tab",
      id: "dafeiyu-market-governance",
      label: () => t("tabLabel"),
      order: 30,
      locale: NS
    }, MarketTab));
  }
};

    })(require, module, exports);
    return module.exports.default ?? module.exports;
  },
});
