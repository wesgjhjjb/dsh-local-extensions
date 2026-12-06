const actions = [
  'start',
  'status',
  'cancel',
  'history',
  'report',
  'objects',
  'issues',
  'issue',
  'disposition',
  'export',
  'diagnose',
  'capabilities',
];

const actionRequirements = {
  issue: ['issueId'],
  disposition: ['issueId', 'state'],
  diagnose: ['symptom'],
};

const enumProperty = (values, description) => ({ type: 'string', enum: values, description });

const operationProperties = {
  scanId: { type: 'string', description: '扫描 ID。省略时使用最新扫描。' },
  issueId: { type: 'string', description: '读取或标记问题单时使用的问题单 ID。' },
  offset: { type: 'integer', description: '分页起始位置，最小为 0。' },
  limit: { type: 'integer', description: '每页条数，范围为 1–100。' },
  query: { type: 'string', description: '搜索对象或问题证据，最多 300 个字符。' },
  severity: enumProperty(
    ['all', 'blocking', 'degraded', 'maintenance', 'info'],
    '问题严重程度筛选。',
  ),
  evidenceLevel: enumProperty(['all', 'static', 'risk'], '证据等级筛选。'),
  disposition: enumProperty(['all', 'open', 'accepted', 'ignored', 'expected'], '处理状态筛选。'),
  state: enumProperty(['open', 'accepted', 'ignored', 'expected'], '要记录的问题处理状态。'),
  format: enumProperty(['markdown', 'json'], '报告导出格式。'),
  symptom: {
    type: 'string',
    description: '故障现象，长度 1–3000 个字符。仅生成静态验证计划。',
  },
};

const actionDescription =
  '操作类型。issue 需要 issueId，disposition 需要 issueId 和 state，diagnose 需要 symptom。';

export const operationSchema = {
  type: 'object',
  properties: {
    action: enumProperty(actions, actionDescription),
    ...operationProperties,
  },
  required: ['action'],
  additionalProperties: false,
};

const allowedKeys = new Set(Object.keys(operationSchema.properties));
const enumValues = new Map(
  Object.entries(operationSchema.properties)
    .filter(([, property]) => property.enum)
    .map(([name, property]) => [name, new Set(property.enum)]),
);
const fieldRules = {
  scanId: { maxLength: 90, pattern: /^[a-zA-Z0-9_-]+$/ },
  issueId: { maxLength: 128, pattern: /^[a-zA-Z0-9_-]+$/ },
  offset: { minimum: 0 },
  limit: { minimum: 1, maximum: 100 },
  query: { maxLength: 300 },
  symptom: { minLength: 1, maxLength: 3000, pattern: /\S/ },
};

function exceedsCodePointLimit(value, limit) {
  let length = 0;
  for (const character of value) {
    length += 1;
    if (length > limit) return true;
  }
  return false;
}

function invalid(message) {
  throw new Error(message);
}

export function validateOperation(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid('操作参数必须为对象');
  }

  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) invalid(`不支持的参数：${key}`);
  }

  if (typeof value.action !== 'string' || !enumValues.get('action').has(value.action)) {
    invalid('操作类型无效');
  }

  for (const [name, property] of Object.entries(operationProperties)) {
    if (!Object.hasOwn(value, name)) continue;
    const field = value[name];

    if (property.type === 'string') {
      if (typeof field !== 'string') invalid(`${name} 类型无效`);
      const rule = fieldRules[name];
      if (rule?.minLength !== undefined && field.length < rule.minLength) {
        invalid(`${name} 不能为空`);
      }
      if (rule?.maxLength !== undefined && exceedsCodePointLimit(field, rule.maxLength)) {
        invalid(`${name} 超过长度限制`);
      }
      if (rule?.pattern && !rule.pattern.test(field)) invalid(`${name} 格式无效`);
      if (property.enum && !enumValues.get(name).has(field)) invalid(`${name} 的值无效`);
      continue;
    }

    if (!Number.isInteger(field)) invalid(`${name} 必须为整数`);
    const rule = fieldRules[name];
    if (rule?.minimum !== undefined && field < rule.minimum) invalid(`${name} 低于最小值`);
    if (rule?.maximum !== undefined && field > rule.maximum) invalid(`${name} 超过最大值`);
  }

  for (const name of actionRequirements[value.action] ?? []) {
    if (!Object.hasOwn(value, name) || value[name] === undefined || value[name] === null) {
      invalid(`${value.action} 操作缺少 ${name}`);
    }
  }

  return value;
}
