import test from 'node:test'
import assert from 'node:assert/strict'
import { audit } from '../lib/audit.js'

test('audits supplied transcript with built-in rules',()=>{const out=audit('- 端口扫描：探测\n- 心脏滴血：破解加密。');assert.equal(out.itemCount,2);assert.ok(out.findings.some(x=>x.status==='表述错误'));assert.ok(out.findings.some(x=>x.status==='OSI归类不恰当'))})
test('quick mode omits reference links',()=>{const out=audit('- ARP欺骗：伪造映射。',{mode:'quick',audience:'creator'});assert.equal(out.sources.length,0);assert.match(out.audienceSummary,/建议改成/)})
test('rejects empty input',()=>assert.throws(()=>audit('  '),/请提供/))
