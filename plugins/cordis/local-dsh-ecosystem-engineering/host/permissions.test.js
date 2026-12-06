import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseSkills} from './skill-diagnostics.js';
import {apply} from './index.js';

test('denied filesystem read stays incomplete, never falls back to Node reads',async()=>{
 let attempted=0;
 const fs={resolve:async()=>{attempted++;throw Object.assign(new Error('denied'),{code:'FS_ACCESS_DENIED'})}};
   const r=await diagnoseSkills({ctx:{get:k=>k==='fs'?fs:undefined},roots:['/tmp/publish-fixture-skills']});
 assert.ok(attempted>0);assert.equal(r.diskComplete,false);assert.equal(r.total,0);assert.ok(r.warnings.length>0);
});
test('aborting a pending filesystem operation terminates diagnostics',async()=>{
 const controller=new AbortController();const fs={resolve:()=>new Promise(()=>{})};
 const pending=diagnoseSkills({ctx:{get:k=>k==='fs'?fs:undefined},roots:['/tmp'],signal:controller.signal});
 controller.abort(new Error('cancelled'));await assert.rejects(pending,/cancelled/);
});
test('broken registry remains unknown instead of complete empty',async()=>{
 const r=await diagnoseSkills({registry:{snapshot:async()=>{throw new Error('discovery failure')}}});
 assert.equal(r.runtimeComplete,null);assert.equal(r.runtimeError.code,'registry-unavailable');
});
test('preset Skill registry takes priority over host registry',async()=>{
 let tool,read=false;const agent={ctx:{get:()=>undefined}};
 const scoped={snapshot:async o=>{read=true;assert.equal(o.scope,agent);return{complete:true,skills:[{name:'scope-only',provider:'runtime',invocation:{modelInvocable:true,userInvocable:true}}]}}};
 const ctx={get:k=>k==='agentPresets'?{serviceFor:(a,key)=>{assert.equal(a,agent);if(key==='workingDirectory')return undefined;assert.equal(key,'skills');return scoped}}:undefined,skills:{snapshot:()=>assert.fail('wrong registry')},workingDirectory:{ensure:async()=>'/tmp'},tools:{register:t=>{if(t.name==='ecosystem_skill_diagnostics')tool=t;return()=>{}}},effect:f=>f(),provide(){}};
 await apply(ctx);const r=await tool.execute({},{agent});assert.equal(read,true);assert.equal(r.runtimeEntries[0].name,'scope-only');
});
