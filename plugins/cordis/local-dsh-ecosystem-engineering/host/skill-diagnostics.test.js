import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {diagnoseSkills} from './skill-diagnostics.js';
test('official parser accepts flat files and differing directory names',async()=>{
 const root=await mkdtemp(join(tmpdir(),'eco-skill-'));
 try {
 await mkdir(join(root,'different-dir'));
 await writeFile(join(root,'different-dir/SKILL.md'),['---','name: valid-name','description: |','  Multiline description','disable-model-invocation: yes','---','body'].join(String.fromCharCode(10)));
 await writeFile(join(root,'flat.md'),['---','name: flat','description: flat skill','---','body'].join(String.fromCharCode(10)));
 await writeFile(join(root,'bad.md'),['---','description: [PRIVATE_TEST_SENTINEL','---','body'].join(String.fromCharCode(10)));
 const r=await diagnoseSkills({roots:[root],registry:{snapshot:async()=>({complete:true,skills:[{name:'valid-name',path:join(root,'different-dir/SKILL.md'),invocation:{modelInvocable:false}}]})}});
 assert.equal(r.total,2);assert.equal(r.entries.find(x=>x.name==='valid-name').status,'user-only');
 assert.equal(r.entries.find(x=>x.name==='flat').status,'not-in-view');assert.ok(r.warnings.some(x=>x.includes('invalid YAML')));assert.ok(!JSON.stringify(r).includes('PRIVATE_TEST_SENTINEL'));
 }finally{await rm(root,{recursive:true,force:true});}
});
test('incomplete snapshot cannot establish absence, scope forwarded',async()=>{
 const scope={id:'agent'};let observed;
 const registry={snapshot:async o=>{observed=o;return{complete:false,skills:[]}},get:async()=>undefined};
 const r=await diagnoseSkills({registry,scope,probeName:'absent'});
 assert.equal(observed.scope,scope);assert.equal(r.runtimeComplete,false);assert.equal(r.probe.status,'unknown');
});
test('cancellation and bad pagination rejected',async()=>{
 const c=new AbortController();c.abort();await assert.rejects(diagnoseSkills({signal:c.signal}));
 await assert.rejects(diagnoseSkills({limit:1000}),/pagination/);
});
