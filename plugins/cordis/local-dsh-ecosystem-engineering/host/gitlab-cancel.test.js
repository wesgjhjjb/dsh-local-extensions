import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {applyGitlab} from './gitlab-host.js';
test('caller abort after prompt retains precommitted DSH session identity',async()=>{
 const stateDir=await mkdtemp(join(tmpdir(),'host-gitlab-cancel-'));const cleanup=[];let service,sessionId,admitted;
 const admission=new Promise(resolve=>admitted=resolve);const env='DSH_ECOSYSTEM_CANCEL_WEBHOOK';process.env[env]='test-secret';
 const controller={create:async r=>{sessionId=r.sessionId;return{sessionId}},prompt:async()=>({accepted:true}),wait:async(_r,signal)=>{admitted();return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));},events:async()=>({records:[]})};
 const ctx={get:k=>k==='sessionController'?controller:undefined,effect:f=>cleanup.push(f()),provide:(name,value)=>{if(name==='ecosystemGitlab')service=value;},tools:{register:()=>()=>{}}};
 try{
  await applyGitlab(ctx,{gitlab:{enabled:true,stateDir,webhookSecretEnv:env,allowedProjectIds:[7],allowedUserIds:[9],cwd:'/tmp',port:0}});
  const status=await service.operate({action:'status'});
  const body={object_kind:'note',project:{id:7},user:{id:9},object_attributes:{id:2,note:'/dsh inspect this',noteable_type:'Issue',action:'create'},issue:{iid:3}};
  await fetch('http://127.0.0.1:'+status.address.port,{method:'POST',headers:{'x-gitlab-token':'test-secret','x-gitlab-event':'Note Hook','content-type':'application/json'},body:JSON.stringify(body)});
  const abort=new AbortController();const operation=service.operate({action:'runNext'},{signal:abort.signal});
  await admission;abort.abort();await operation;
  const jobs=await service.operate({action:'list'});assert.equal(jobs.jobs[0].status,'unknown');assert.equal(jobs.jobs[0].execution.sessionId,sessionId);
 }finally{for(const f of cleanup.reverse())await f();delete process.env[env];await rm(stateDir,{recursive:true,force:true});}
});
