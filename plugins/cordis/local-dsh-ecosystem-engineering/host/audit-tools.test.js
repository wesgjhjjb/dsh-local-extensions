import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {applyAuditTools,authorizedAuditPath} from './audit-tools.js';

test('configured auditRoots and every Agent file read are enforced',async()=>{
 const root=await fs.mkdtemp(join(tmpdir(),'audit-host-'));const tools=new Map();
 try{
  await fs.writeFile(join(root,'package.json'),JSON.stringify({name:'fixture',version:'1.0.0'}));
  let reads=0,deny=false;
  const agentFs={processPathFromHostPath:p=>p,processPath:t=>t.path,resolve:async p=>({path:p}),stat:async t=>fs.stat(t.path),listDir:async t=>(await fs.readdir(t.path)).map(name=>({name})),readBytes:async t=>{reads++;if(deny)throw new Error('Agent denies read');return fs.readFile(t.path);}};
  const ctx={effect:f=>f(),tools:{register:t=>{tools.set(t.name,t);return()=>tools.delete(t.name);}}};
  applyAuditTools(ctx,{auditRoots:[root]});
  const exec={agent:{ctx:{get:k=>k==='fs'?agentFs:undefined}}};
  const result=await tools.get('ecosystem_package_inspect').execute({directory:root},exec);
  assert.equal(result.version,'1.0.0');assert.ok(reads>0);
  deny=true;await assert.rejects(tools.get('ecosystem_package_inspect').execute({directory:root},exec),/Agent denies read/);
  await assert.rejects(authorizedAuditPath(tmpdir(),[root]),/outside configured/);
  await assert.rejects(tools.get('ecosystem_package_inspect').execute({directory:root},{agent:{ctx:{get:()=>undefined}}}),/filesystem unavailable/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
