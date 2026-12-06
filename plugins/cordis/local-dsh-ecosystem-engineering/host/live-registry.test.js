import test from 'node:test';
import assert from 'node:assert/strict';
import {Context} from '@deepseek-ai/cordis';
import SkillRegistry from '@deepseek-ai/dsh-skill';
import {diagnoseSkills} from './skill-diagnostics.js';

test('real Cordis SkillRegistry visibility, load probe and unregister',async()=>{
 const ctx=new Context();const fiber=ctx.plugin(SkillRegistry);
 await new Promise(resolve=>ctx.inject(['skills'],()=>resolve()));
 const undo=ctx.skills.register({name:'live-example',description:'Live test Skill',content:'PRIVATE_BODY_SENTINEL',source:'runtime',invocation:{modelInvocable:false,userInvocable:true}});
 try {
  const result=await diagnoseSkills({registry:ctx.skills,probeName:'live-example'});
  assert.equal(result.runtimeComplete,true);assert.equal(result.runtimeTotal,1);
  assert.equal(result.runtimeEntries[0].invocation.modelInvocable,false);
  assert.equal(result.probe.status,'loadable');assert.ok(!JSON.stringify(result).includes('PRIVATE_BODY_SENTINEL'));
  undo();const after=await diagnoseSkills({registry:ctx.skills,probeName:'live-example'});
  assert.equal(after.runtimeTotal,0);assert.equal(after.probe.status,'not-loadable');
 }finally{undo();await fiber.dispose();}
});
