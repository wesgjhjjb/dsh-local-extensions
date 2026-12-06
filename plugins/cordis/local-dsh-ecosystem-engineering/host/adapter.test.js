import test from 'node:test';
import assert from 'node:assert/strict';
import {apply} from './index.js';

test('tool resolves calling Agent cwd and forwards exact scope; cleanup unregisters tool',async()=>{
   const agent={id:'a1'};let lookup,tool,auditTool;const disposers=[];
     const ctx={get:key=>key==='agentPresets'?{serviceFor:(_agent,name)=>name==='workingDirectory'?{ensure:async a=>{assert.equal(a,agent);return '/tmp'}}:name==='skills'?{snapshot:async o=>{lookup=o;return{complete:false,skills:[]}}}:undefined}:undefined,tools:{register:t=>{if(t.name==='ecosystem_skill_diagnostics')tool=t;if(t.name==='ecosystem_extension_audit_report')auditTool=t;return()=>{if(t.name==='ecosystem_skill_diagnostics')tool=null;if(t.name==='ecosystem_extension_audit_report')auditTool=null}}},effect:f=>disposers.push(f()),provide(){}};
     await apply(ctx);assert.equal(tool.name,'ecosystem_skill_diagnostics');assert.equal(auditTool.name,'ecosystem_extension_audit_report');
 const result=await tool.execute({roots:[]},{agent});
 assert.equal(lookup.scope,agent);assert.equal(lookup.cwd,'/tmp');assert.equal(result.view,'calling-agent');
 for(const dispose of disposers)dispose();assert.equal(tool,null);
});
