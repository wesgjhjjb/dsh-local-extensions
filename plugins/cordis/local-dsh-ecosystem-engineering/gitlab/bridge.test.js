import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBridge } from './index.js';

const event = (id=1, note='/dsh inspect this issue') => ({object_kind:'note',project:{id:7},user:{id:9},object_attributes:{id,note,noteable_type:'Issue',action:'create'},issue:{iid:3}});
async function server(t, handler) {
 const s=createServer(handler); await new Promise(r=>s.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>{s.closeAllConnections();s.close(r);})); return 'http://127.0.0.1:'+s.address().port;
}
async function fixture(t, extra={}) {
 const stateDir=await mkdtemp(join(tmpdir(),'gitlab-test-'));
 const options={stateDir,webhookSecret:'secret',allowedProjectIds:[7],allowedUserIds:[9],execute:async()=>({text:'Analysis complete'}),retryDelayMs:1,...extra};
 const bridge=await createBridge(options); t.after(async()=>{await bridge.close();await rm(stateDir,{recursive:true,force:true});});
 const url=await server(t,(req,res)=>bridge.handleWebhook(req,res));
 const post=(body=event(),secret='secret')=>fetch(url,{method:'POST',headers:{'x-gitlab-token':secret,'x-gitlab-event':'Note Hook','content-type':'application/json'},body:JSON.stringify(body)});
 return {bridge,post,options};
}
test('HTTP authentication, allowlists, prefix and durable deduplication',async t=>{
 let executions=0; const {bridge,post}=await fixture(t,{execute:async job=>{executions++;assert.equal(job.prompt,'inspect this issue');return 'done';}});
 assert.equal((await post(event(),'bad')).status,401);
 const forbidden=event(); forbidden.user.id=8; assert.equal((await post(forbidden)).status,403);
 const other=event(); other.project.id=8; assert.equal((await post(other)).status,403);
 assert.equal((await post(event(2,'/dshx ignore'))).status,202);
 const responses=await Promise.all([post(),post()]); assert.deepEqual(responses.map(r=>r.status),[202,202]);
 await bridge.drain(); assert.equal(executions,1); assert.equal(bridge.listJobs().length,1);
 assert.equal(bridge.listJobs()[0].delivery.status,'disabled');
});

test('REST issue and merge request writeback retries 429 and 503 without rerunning executor',async t=>{
 const calls=[]; let executions=0;
 const gitlabUrl=await server(t,async(req,res)=>{
   let body='';for await(const chunk of req)body+=chunk;
   calls.push({url:req.url,token:req.headers['private-token'],body:JSON.parse(body).body});
   const status=calls.length===1?429:calls.length===2?503:201;
   res.writeHead(status,{'Retry-After':'0'});res.end('{}');
 });
 const {bridge,post}=await fixture(t,{allowOutbound:true,gitlabUrl,apiToken:'api-secret',execute:async()=>{executions++;return {text:'verified result',sessionId:'s-1'};}});
 await post(); await bridge.drain();
 assert.equal(executions,1);assert.equal(calls.length,3);
 assert.equal(calls[0].url,'/api/v4/projects/7/issues/3/notes');assert.equal(calls[0].token,'api-secret');
 assert.match(calls[2].body,/verified result/);assert.match(calls[2].body,/dsh-bridge:7:1/);
 assert.equal(bridge.getJob('7:1').delivery.status,'sent');assert.equal(bridge.getJob('7:1').result.sessionId,'s-1');
 const mr=event(2);mr.object_attributes.noteable_type='MergeRequest';mr.merge_request={iid:6};delete mr.issue;
 await post(mr);await bridge.drain();assert.equal(calls[3].url,'/api/v4/projects/7/merge_requests/6/notes');
});
test('REST disconnect is unknown and cannot be automatically or manually replayed',async t=>{
 let requests=0;
 const gitlabUrl=await server(t,(req,res)=>{requests++;req.socket.destroy();});
 const {bridge,post}=await fixture(t,{allowOutbound:true,gitlabUrl,apiToken:'token'});
 await post();await bridge.drain();assert.equal(bridge.getJob('7:1').delivery.status,'unknown');
 await bridge.drain();assert.equal(requests,1);await assert.rejects(bridge.retryJob('7:1'),/reconciliation/);
});
test('safe execution rejection retries, execution-unknown never retries, cancellation persists unknown',async t=>{
 let count=0;
 const {bridge,post}=await fixture(t,{execute:async()=>{if(++count===1)throw Object.assign(new Error('busy before execution'),{safeToRetry:true,retryable:true});return 'success';}});
 await post();await bridge.drain();assert.equal(count,2);assert.equal(bridge.getJob('7:1').status,'succeeded');
 const unknown=await fixture(t,{execute:async()=>{throw Object.assign(new Error('uncertain'),{code:'execution-unknown',safeToRetry:true,retryable:true});}});
 await unknown.post();await unknown.bridge.drain();assert.equal(unknown.bridge.getJob('7:1').status,'unknown');assert.equal(unknown.bridge.getJob('7:1').attempts,1);
 await assert.rejects(unknown.bridge.retryJob('7:1'),/reconciliation/);
 let began;const ready=new Promise(r=>began=r);const controller=new AbortController();
 const cancelled=await fixture(t,{execute:async(job,{signal})=>{assert.ok(signal);began();await new Promise(()=>{});}});
 await cancelled.post();const running=cancelled.bridge.runNext({signal:controller.signal});await ready;controller.abort();await running;
 assert.equal(cancelled.bridge.getJob('7:1').status,'unknown');
});
test('input size, malformed JSON, empty command and body timeout are rejected over HTTP',async t=>{
 const {bridge,post}=await fixture(t,{maxBodyBytes:512,requestTimeoutMs:30});
 assert.equal((await post(event(1,'/dsh '+ 'a'.repeat(1024)))).status,413);
 assert.equal((await post(event(2,'/dsh'))).status,400);
 const url=await server(t,bridge.handleWebhook);
 assert.equal((await fetch(url,{method:'POST',headers:{'x-gitlab-token':'secret'},body:'{'})).status,400);
 const status=await new Promise((resolve,reject)=>{
  const req=request(url,{method:'POST',headers:{'x-gitlab-token':'secret','Content-Length':'100'}},res=>{res.resume();resolve(res.statusCode);req.destroy();});
  req.on('error',reject);req.write('{');
 });
 assert.equal(status,408);
});
async function crashed(t, mode, gitlabUrl) {
 const stateDir=await mkdtemp(join(tmpdir(),'gitlab-crash-'));
 t.after(()=>rm(stateDir,{recursive:true,force:true}));
 const child=fork(new URL('./crash-worker.js',import.meta.url),[stateDir,...gitlabUrl?[gitlabUrl]:[]],{stdio:['ignore','ignore','pipe','ipc']});
 t.after(()=>{if(child.exitCode===null)child.kill('SIGKILL');});
 const [{port}]=await once(child,'message');
 const response=await fetch('http://127.0.0.1:'+port,{method:'POST',headers:{'x-gitlab-token':'secret','x-gitlab-event':'Note Hook'},body:JSON.stringify(event())});assert.equal(response.status,202);await response.json();
 if(mode!=='pending'){const phase=once(child,'message');child.send('run');await phase;}
 return {child,stateDir};
}
for(const mode of ['pending','running'])test('SIGKILL restart recovers '+mode+' with durable dedupe and exclusive owner',async t=>{
 const {child,stateDir}=await crashed(t,mode);
 const options={stateDir,webhookSecret:'secret',allowedProjectIds:[7],allowedUserIds:[9],execute:async()=> 'recovered'};
 await assert.rejects(createBridge(options),/owned/);
 const exit=once(child,'exit');child.kill('SIGKILL');await exit;
 const bridge=await createBridge(options);t.after(()=>bridge.close());
 assert.equal(bridge.getJob('7:1').status,mode==='running'?'unknown':'pending');
 await bridge.drain();assert.equal(bridge.getJob('7:1').status,mode==='running'?'unknown':'succeeded');
 assert.equal(bridge.listJobs().length,1);await bridge.close();
});
test('SIGKILL during REST POST recovers delivery unknown without a second POST',async t=>{
 let received;const ready=new Promise(r=>received=r);let requests=0;
 const gitlabUrl=await server(t,(req,res)=>{requests++;received();});
 const {child,stateDir}=await crashed(t,'running',gitlabUrl);await ready;
 const exit=once(child,'exit');child.kill('SIGKILL');await exit;
 const bridge=await createBridge({stateDir,webhookSecret:'secret',allowedProjectIds:[7],allowedUserIds:[9],execute:async()=>assert.fail('must not execute'),allowOutbound:true,gitlabUrl,apiToken:'token'});
 t.after(()=>bridge.close());assert.equal(bridge.getJob('7:1').delivery.status,'unknown');await bridge.drain();assert.equal(requests,1);await bridge.close();
});

test('bounded queue preserves dedupe and truncates results without arbitrary executor metadata',async t=>{
 const {bridge,post}=await fixture(t,{maxJobs:1,maxResultChars:5,execute:async()=>({text:'123456789',sessionId:'safe-id',secret:'do not persist'})});
 await post();assert.equal((await post(event(2))).status,503);assert.equal((await post()).status,202);
 await bridge.drain();assert.deepEqual(bridge.getJob('7:1').result,{text:'12345',sessionId:'safe-id',truncated:true});
 assert.equal((await post(event(2))).status,503);
});
test('execution exceptions cannot expose secrets through public job snapshots',async t=>{
 const {bridge,post}=await fixture(t,{execute:async()=>{throw new Error('PRIVATE-TOKEN super-secret');}});
 await post();await bridge.drain();assert.doesNotMatch(JSON.stringify(bridge.listJobs()),/super-secret|PRIVATE-TOKEN/);
});
test('permanent REST rejection is bounded and explicit retry never repeats execution',async t=>{
 let requests=0,executions=0;const gitlabUrl=await server(t,(req,res)=>{res.writeHead(++requests===1?403:201);res.end('{}');});
 const {bridge,post}=await fixture(t,{gitlabUrl,apiToken:'token',allowOutbound:true,execute:async()=>{executions++;return 'result';}});
 await post();await bridge.drain();assert.equal(bridge.getJob('7:1').delivery.status,'failed');assert.equal(requests,1);
 await bridge.retryJob('7:1');await bridge.drain();assert.equal(bridge.getJob('7:1').delivery.status,'sent');assert.equal(executions,1);
});

test('restart with outbound disabled cannot deliver a previously queued REST retry',async t=>{
 let requests=0;const gitlabUrl=await server(t,(req,res)=>{requests++;res.writeHead(503);res.end('{}');});
 const {bridge,post,options}=await fixture(t,{allowOutbound:true,gitlabUrl,apiToken:'token',retryDelayMs:0});
 await post();await bridge.runNext();assert.equal(bridge.getJob('7:1').delivery.status,'retry');await bridge.close();
 const reopened=await createBridge({...options,allowOutbound:false});t.after(()=>reopened.close());
 await reopened.drain();assert.equal(reopened.getJob('7:1').delivery.status,'disabled');assert.equal(requests,1);await reopened.close();
});

test('execution-unknown retains only a safe session identity across restart',async t=>{
 const {bridge,post,options}=await fixture(t,{execute:async()=>{throw Object.assign(new Error('token=private'),{code:'execution-unknown',sessionId:'gitlab-0123456789abcdef'});}});
 await post();await bridge.drain();assert.deepEqual(bridge.getJob('7:1').execution,{sessionId:'gitlab-0123456789abcdef'});
 await bridge.close();const reopened=await createBridge(options);t.after(()=>reopened.close());
 assert.equal(reopened.getJob('7:1').status,'unknown');
 assert.deepEqual(reopened.getJob('7:1').execution,{sessionId:'gitlab-0123456789abcdef'});
 assert.doesNotMatch(JSON.stringify(reopened.listJobs()),/private/);await reopened.close();
 for(const sessionId of ['bad/id','x'.repeat(129),'',42]){
  const invalid=await fixture(t,{execute:async()=>{throw Object.assign(new Error('hidden'),{code:'execution-unknown',sessionId});}});
  await invalid.post();await invalid.bridge.drain();assert.equal(invalid.bridge.getJob('7:1').execution,undefined);
 }
});

test('session identity is durable before dispatch and survives cancellation race and restart',async t=>{
 const controller=new AbortController();let started;
 const ready=new Promise(r=>started=r);let observed;
 const {bridge,post,options}=await fixture(t,{
  sessionIdFor:job=>{assert.equal(job.status,'pending');return 'gitlab-statically-known';},
  execute:async(job,{signal})=>{
   try {
    const saved=JSON.parse(await readFile(join(options.stateDir,'queue.json'),'utf8')).jobs[0];
    assert.equal(saved.status,'running');assert.deepEqual(saved.execution,{sessionId:'gitlab-statically-known'});
    assert.deepEqual(job.execution,{sessionId:'gitlab-statically-known'});
   }catch(error){observed=error;}
   started();await new Promise((_,reject)=>signal.addEventListener('abort',()=>{
    queueMicrotask(()=>reject(Object.assign(new Error('late executor abort'),{code:'execution-unknown',sessionId:'gitlab-statically-known'})));
   },{once:true}));
  }
 });
 await post();const work=bridge.runNext({signal:controller.signal});await ready;controller.abort();await work;
 if(observed)throw observed;
 assert.equal(bridge.getJob('7:1').status,'unknown');assert.deepEqual(bridge.getJob('7:1').execution,{sessionId:'gitlab-statically-known'});
 await bridge.close();const reopened=await createBridge(options);t.after(()=>reopened.close());
 assert.equal(reopened.getJob('7:1').status,'unknown');assert.deepEqual(reopened.getJob('7:1').execution,{sessionId:'gitlab-statically-known'});await reopened.close();
});
