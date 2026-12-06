const DEFAULT_LIMITS = { maxFileBytes: 512 * 1024, maxFiles: 500, maxTotalBytes: 16 * 1024 * 1024 };
const SCRIPT_EXTENSIONS = new Set(['.sh', '.bash', '.zsh', '.ps1', '.bat', '.cmd', '.py', '.js', '.cjs', '.mjs', '.ts', '.rb', '.pl', '.php']);
const DANGEROUS_PATTERNS = [
  { ruleId: 'recursive-delete', title: '递归删除操作线索', pattern: /\b(?:rm\s+(?:-[a-z]*r[a-z]*f[a-z]*|-[a-z]*f[a-z]*r[a-z]*|-[a-z]*r[a-z]*|--recursive)(?:\s+-f)?\s+|shutil\.rmtree\s*\(|(?:fs\.)?rm(?:Sync)?\s*\([^\n]{0,160}\brecursive\s*:\s*true|Remove-Item\b[^\n]{0,160}\s-Recurse\b)/i },
  { ruleId: 'credential-read', title: '凭据读取线索', pattern: /(?:\b(?:cat|type|Get-Content|readFileSync|readFile|open|source)\b[^\n]{0,120}(?:\.env|\.ssh|id_rsa|id_ed25519|credentials|secrets?)|(?:\.env|\.ssh|id_rsa|id_ed25519|credentials|secrets?)[^\n]{0,120}\b(?:cat|type|Get-Content|readFileSync|readFile|open|source)\b|\bprocess\.env\.[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)\b)/i },
  { ruleId: 'external-download', title: '外联下载或请求线索', pattern: /\b(?:curl|wget|Invoke-WebRequest|Invoke-RestMethod)\b|\b(?:requests\.get|urllib\.request\.urlopen|fetch)\s*\(/i },
  { ruleId: 'obfuscated-execution', title: '动态或混淆执行线索', pattern: /\b(?:eval|exec|Function|Invoke-Expression|IEX)\s*\(|\bbase64\s+(?:--decode|-d)\b[^\n]{0,120}(?:\|\s*(?:sh|bash|python|node)\b)?/i },
];
const BACKTICK = String.fromCharCode(96);
const FENCE_START = new RegExp('^ {0,3}(' + BACKTICK + '{3,}|~{3,})');

function utf8ByteLength(text, stopAfter = Infinity) {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else bytes += 3;
    } else bytes += 3;
    if (bytes > stopAfter) return bytes;
  }
  return bytes;
}

function normalizePath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.includes('\0')) return null;
  const value = path.replace(/\\/g, '/');
  if (value.startsWith('/') || /^[a-zA-Z]:/.test(value) || value.startsWith('//')) return null;
  const parts = [];
  for (const part of value.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') return null;
    parts.push(part);
  }
  return parts.join('/');
}

function isPlainRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function limitsFrom(options) {
  if (!isPlainRecord(options)) throw new TypeError('options must be a plain object');
  const limits = {};
  for (const [key, fallback] of Object.entries(DEFAULT_LIMITS)) {
    const value = options[key] ?? fallback;
    if (!Number.isSafeInteger(value) || value < 1) throw new TypeError(key + ' must be a positive safe integer');
    limits[key] = Math.min(value, fallback);
  }
  for (const key of Object.keys(options)) {
    if (!Object.hasOwn(DEFAULT_LIMITS, key)) throw new TypeError('unsupported option: ' + key);
  }
  return limits;
}

const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bBearer\s+[A-Za-z0-9_.~+\/=-]+/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
];
const ASSIGNED_SECRET = /((?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd)\s*[:=]\s*)(["'\x60]?)([^\s"'\x60,;]+)\2/gi;

function redactSecrets(text) {
  let redacted = String(text);
  for (const pattern of SECRET_PATTERNS) redacted = redacted.replace(pattern, '[REDACTED]');
  return redacted.replace(ASSIGNED_SECRET, (match, prefix, quote) => prefix + quote + '[REDACTED]' + quote);
}

function addFinding(findings, ruleId, title, severity, path, line, excerpt, details = {}) {
  const safeDetails = {};
  for (const [key, value] of Object.entries(details)) safeDetails[key] = typeof value === 'string' ? redactSecrets(value) : value;
  findings.push({ ruleId, title, severity, evidence: { path, line, excerpt: redactSecrets(String(excerpt)).slice(0, 240) }, ...safeDetails });
}

function maskInlineCode(line) {
  const characters = line.split('');
  for (let index = 0; index < line.length;) {
    if (line[index] !== BACKTICK) { index += 1; continue; }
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
    if (closingStart < 0) { index = runEnd; continue; }
    for (let maskAt = index; maskAt < closingEnd; maskAt += 1) characters[maskAt] = ' ';
    index = closingEnd;
  }
  return characters.join('');
}

function maskMarkdown(source) {
  let fence = null;
  return source.split('\n').map(line => {
    const marker = FENCE_START.exec(line);
    if (marker) {
      if (!fence) fence = { character: marker[1][0], length: marker[1].length };
      else if (marker[1][0] === fence.character && marker[1].length >= fence.length && !line.slice(marker[0].length).trim()) fence = null;
      return ' '.repeat(line.length);
    }
    if (fence) return ' '.repeat(line.length);
    return maskInlineCode(line);
  });
}

function yamlScalar(value) {
  let scalar = value.trim();
  if (!scalar) return { value: '', valid: true };
  if (scalar[0] === '"') {
    try {
      const parsed = JSON.parse(scalar);
      return typeof parsed === 'string' ? { value: parsed, valid: true } : { value: '', valid: false };
    } catch { return { value: '', valid: false }; }
  }
  if (scalar[0] === "'") {
    if (scalar.length < 2 || scalar.at(-1) !== "'") return { value: '', valid: false };
    return { value: scalar.slice(1, -1).replace(/''/g, "'"), valid: true };
  }
  scalar = scalar.replace(/\s+#.*$/, '').trim();
  if (/^(?:[!&*]|\[|\{|>|\|)/.test(scalar)) return { value: '', valid: false };
  const implicitScalar = /^(?:null|~|true|false|[-+]?(?:0|[1-9][0-9_]*)(?:\.[0-9_]*)?(?:[eE][-+]?[0-9_]+)?|[-+]?\.inf|\.nan|[0-9]{4}-[0-9]{2}-[0-9]{2})$/i;
  if (implicitScalar.test(scalar)) return { value: '', valid: false };
  return { value: scalar, valid: true };
}

function parseFrontmatter(text) {
  const lines = text.replace(/^\uFEFF/, '').split('\n');
  if (lines[0]?.trim() !== '---') return { fields: {}, fieldLines: {}, endLine: 0, valid: false };
  let end = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (/^(?:---|\.\.\.)\s*$/.test(lines[index])) { end = index; break; }
  }
  if (end < 0) return { fields: {}, fieldLines: {}, endLine: 0, valid: false };
  const fields = {};
  const fieldLines = {};
  let valid = true;
  for (let index = 1; index < end; index += 1) {
    const match = /^(name|description)\s*:\s*(.*)$/.exec(lines[index]);
    if (!match) continue;
    const key = match[1];
    if (Object.hasOwn(fields, key)) { valid = false; continue; }
    fieldLines[key] = index + 1;
    if (key === 'description' && /^(?:[>|][+-]?)\s*(?:#.*)?$/.test(match[2])) {
      const folded = match[2].trim()[0] === '>';
      const block = [];
      while (index + 1 < end && (/^\s/.test(lines[index + 1]) || lines[index + 1] === '')) block.push(lines[++index].trim());
      fields.description = block.join(folded ? ' ' : '\n').trim();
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
    for (const match of lines[index].matchAll(linkPattern)) links.push({ target: match[1].replace(/^<|>$/g, ''), line: index + 1, excerpt: match[0] });
  }
  return links;
}

function resolveRelative(sourcePath, target) {
  if (!target || target.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//') || target.startsWith('/')) return { kind: 'external' };
  let decoded;
  try { decoded = decodeURIComponent(target.split(/[?#]/, 1)[0]); } catch { return { kind: 'invalid' }; }
  const parts = sourcePath.split('/');
  parts.pop();
  for (const part of decoded.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!parts.length) return { kind: 'escape' };
      parts.pop();
    } else parts.push(part);
  }
  return { kind: 'local', path: parts.join('/') };
}

function pathIsSelected(path, selectedPaths) {
  if (selectedPaths.has(path)) return true;
  const prefix = path ? path + '/' : '';
  for (const selected of selectedPaths) if (selected.startsWith(prefix)) return true;
  return false;
}

function auditSkillFiles(files, options = {}) {
  if (!Array.isArray(files)) throw new TypeError('files must be an array of text records');
  const limits = limitsFrom(options);
  const findings = [];
  const skills = [];
  const selectedPaths = new Set();
  const accepted = [];
  let status = 'complete';
  let filesScanned = 0;
  let totalBytes = 0;
  const partial = (ruleId, title, path, excerpt) => {
    status = 'partial';
    addFinding(findings, ruleId, title, 'warning', path || '(selection)', 1, excerpt);
  };

  const fileCount = Math.min(files.length, limits.maxFiles);
  const selectionTruncated = files.length > fileCount;
  if (selectionTruncated) partial('file-count-limit', '选择文件数量超过扫描上限', '(selection)', String(files.length - fileCount) + ' 个文件未扫描');

  for (let index = 0; index < fileCount; index += 1) {
    const file = files[index];
    if (!isPlainRecord(file) || typeof file.path !== 'string' || typeof file.text !== 'string' || !Number.isSafeInteger(file.size) || file.size < 0)
      throw new TypeError('each file must be a plain { path, size, text } record');
    const path = normalizePath(file.path);
    if (!path) { partial('invalid-path', '文件路径不是安全的相对路径', file.path, '该文件未扫描'); continue; }
    if (selectedPaths.has(path)) { partial('duplicate-path', '选择中存在重复文件路径', path, '重复路径未扫描'); continue; }
    selectedPaths.add(path);

    const isSkillFile = path === 'SKILL.md' || path.endsWith('/SKILL.md');
    if (file.size > limits.maxFileBytes) {
      status = 'partial';
      if (isSkillFile) {
        skills.push({ directory: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '.', path, name: null, description: null });
        addFinding(findings, 'skill-file-too-large', 'SKILL.md 超过单文件大小限制', 'warning', path, 1, '文件未读取或解析');
      } else partial('file-size-limit', '单文件超过扫描大小上限', path, '文件未扫描');
      continue;
    }
    const size = utf8ByteLength(file.text, limits.maxFileBytes);
    if (size > limits.maxFileBytes) {
      status = 'partial';
      if (isSkillFile) {
        skills.push({ directory: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '.', path, name: null, description: null });
        addFinding(findings, 'skill-file-too-large', 'SKILL.md 超过单文件大小限制', 'warning', path, 1, '文本超过限制，未解析');
      } else partial('file-size-limit', '单文件超过扫描大小上限', path, '文件未扫描');
      continue;
    }
    const accountedSize = Math.max(file.size, size);
    if (totalBytes + accountedSize > limits.maxTotalBytes) { partial('total-size-limit', '选择文本总量超过扫描上限', path, '该文件未扫描'); continue; }
    accepted.push({ path, text: file.text, size: accountedSize });
    totalBytes += accountedSize;
    filesScanned += 1;
  }

  const parsedSkills = [];
  for (const file of accepted) {
    if (file.path !== 'SKILL.md' && !file.path.endsWith('/SKILL.md')) continue;
    const directory = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '.';
    const frontmatter = parseFrontmatter(file.text);
    const skill = {
      directory,
      path: file.path,
      name: typeof frontmatter.fields.name === 'string' && frontmatter.fields.name.trim() ? redactSecrets(frontmatter.fields.name.trim()) : null,
      description: typeof frontmatter.fields.description === 'string' && frontmatter.fields.description.trim() ? redactSecrets(frontmatter.fields.description.trim()) : null,
    };
    skills.push(skill);
    parsedSkills.push({ ...skill, frontmatter });
    if (!frontmatter.valid) addFinding(findings, 'frontmatter-invalid', 'SKILL.md frontmatter 缺失或不支持', 'warning', file.path, 1, file.text.split('\n', 1)[0] || '(空文件)');
    if (!file.text.trim()) addFinding(findings, 'skill-file-empty', 'SKILL.md 为空', 'warning', file.path, 1, '(空文件)');
    if (!skill.name) addFinding(findings, 'skill-name-missing', '缺少 Skill name', 'warning', file.path, frontmatter.fieldLines.name || 1, 'frontmatter 未提供非空 name');
    else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.name) || skill.name.length > 64)
      addFinding(findings, 'skill-name-nonstandard', 'Skill 名称不符合规范', 'warning', file.path, frontmatter.fieldLines.name || 1, 'name: ' + skill.name);
    if (!skill.description) addFinding(findings, 'skill-description-missing', '缺少 Skill description', 'warning', file.path, frontmatter.fieldLines.description || 1, 'frontmatter 未提供非空 description');
  }

  const names = new Map();
  for (const skill of parsedSkills) {
    if (!skill.name) continue;
    const previous = names.get(skill.name) ?? [];
    previous.push(skill);
    names.set(skill.name, previous);
  }
  for (const [name, duplicates] of names) {
    if (duplicates.length < 2) continue;
    for (const skill of duplicates) addFinding(findings, 'skill-name-duplicate', '发现重复 Skill 名称', 'warning', skill.path, skill.frontmatter.fieldLines.name || 1, 'name: ' + name, { name });
  }

  if (selectionTruncated && parsedSkills.length)
    addFinding(findings, 'markdown-links-unverified', '文件选择被截断，本地链接覆盖未验证', 'warning', parsedSkills[0].path, 1, '文件数达到上限，未扫描项中可能包含链接目标。');

  parsedSkills.sort((left, right) => right.directory.length - left.directory.length);
  for (const file of accepted) {
    const owner = parsedSkills.find(skill => skill.directory === '.' || file.path.startsWith(skill.directory + '/'));
    if (!owner) continue;
    if (/\.md$/i.test(file.path) && !selectionTruncated) {
      const skipLines = file.path === owner.path ? owner.frontmatter.endLine : 0;
      for (const link of markdownLinks(file.text, skipLines)) {
        const target = resolveRelative(file.path, link.target);
        if (target.kind === 'external') continue;
        if (target.kind !== 'local' || !pathIsSelected(target.path, selectedPaths))
          addFinding(findings, 'markdown-link-missing', 'Markdown 相对链接目标不在所选文件中', 'warning', file.path, link.line, link.excerpt, { target: target.kind === 'local' ? target.path : link.target });
      }
    }
    const extension = file.path.includes('.') ? file.path.slice(file.path.lastIndexOf('.')).toLowerCase() : '';
    const isSkillMarkdown = file.path === owner.path;
    if (!isSkillMarkdown && !SCRIPT_EXTENSIONS.has(extension)) continue;
    const sourceLines = file.text.split('\n');
    const visibleLines = /\.md$/i.test(file.path) ? maskMarkdown(file.text) : sourceLines;
    const firstBodyLine = isSkillMarkdown ? owner.frontmatter.endLine : 0;
    for (let index = firstBodyLine; index < visibleLines.length; index += 1) {
      for (const rule of DANGEROUS_PATTERNS) {
        if (rule.pattern.test(visibleLines[index]))
          addFinding(findings, rule.ruleId, rule.title, 'warning', file.path, index + 1, sourceLines[index].trim());
      }
    }
  }

  return { status, filesScanned, totalBytes, skills, findings };
}

module.exports = { auditSkillFiles };