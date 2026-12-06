import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {applyGitlab} from './gitlab-host.js';

test('Host webhook to durable job to verified DSH output, outbound disabled',async()=>{
 const stateDir=await mkdtemp(join(tmpdir(),'host-gitlab-'));const cleanup=[];let service,sessionId;
 const env='DSH_ECOSYSTEM_TEST_WEBHOOK';process.env[env]='local-test-secret';
 const controller={create:async r=>{sessionId=r.sessionId;return{sessionId}},prompt:async r=>{assert.equal(r.sessionId,sessionId);return{accepted:true}},wait:async()=>({reason:'idle',state:{cursor:7},output:{records:[{event:{data:{content:[{type:'text',text:'done'}]}}}]}}),events:async()=>({records:[{event:{type:'turn/end',data:{reason:{kind:'completed'}}}}]})};
 const ctx={get:k=>k==='sessionController'?controller:undefined,effect:f=>cleanup.push(f()),provide:(name,value)=>{if(name==='ecosystemGitlab')service=value;},tools:{register:()=>()=>{}}};
 try{
  await applyGitlab(ctx,{gitlab:{enabled:true,stateDir,webhookSecretEnv:env,allowedProjectIds:[7],allowedUserIds:[9],cwd:'/tmp',port:0}});
  const status=await service.operate({action:'status'});assert.equal(status.outboundEnabled,false);
  const event={object_kind:'note',project:{id:7},user:{id:9},object_attributes:{id:1,note:'/dsh inspect this',noteable_type:'Issue',action:'create'},issue:{iid:3}};
  const response=await fetch('http://127.0.0.1:'+status.address.port,{method:'POST',headers:{'x-gitlab-token':'local-test-secret','x-gitlab-event':'Note Hook','content-type':'application/json'},body:JSON.stringify(event)});
  assert.equal(response.status,202);assert.equal((await service.operate({action:'runNext'})).result,true);
  const jobs=await service.operate({action:'list'});assert.equal(jobs.jobs[0].status,'succeeded');assert.equal(jobs.jobs[0].delivery.status,'disabled');
 }finally{for(const f of cleanup.reverse())await f();delete process.env[env];await rm(stateDir,{recursive:true,force:true});}
});
