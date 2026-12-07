import test from 'node:test';
import assert from 'node:assert/strict';
import { audit } from '../audit.js';

test('counts supplied transcript items and catches known errors', () => {
  const text = '按 OSI七层模型梳理30种攻击。\n物理层 (L1)\n- 无线干扰：噪声。\n- 电磁窃听：信号。\n传输层 (L4)\n- 端口扫描：探测。\n表示层 (L6)\n- 心脏滴血：破解加密。\n应用层 (L7)\n- 零日攻击：漏洞。\n- AI提示注入：提示。';
  const out = audit(text);
  assert.equal(out.itemCount, 6);
  assert.equal(out.verdict, '存在明确错误');
  assert.ok(out.findings.some(x => x.status === '数量不符'));
  assert.ok(out.findings.some(x => x.status === '表述错误'));
  assert.ok(out.findings.some(x => x.status === 'OSI归类不恰当' && x.claim === '端口扫描'));
  assert.ok(out.sources.length > 0);
});

test('quick mode has no sources and audience copy changes', () => {
  const a = audit('- ARP欺骗：伪造映射。', { mode: 'quick', audience: 'creator' });
  assert.equal(a.mode, 'quick');
  assert.equal(a.sources.length, 0);
  assert.match(a.audienceSummary, /建议改成/);
});

test('empty input gives actionable validation error', () => {
  assert.throws(() => audit('  '), /请提供/);
});
