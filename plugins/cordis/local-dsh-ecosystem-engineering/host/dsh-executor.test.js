import test from 'node:test';
import assert from 'node:assert/strict';
import {createDshExecutor} from './dsh-executor.js';
test('deduplicated session identity and actual assistant content required',async()=>{
 let id,request;
 const controller={events:async()=>({records:[{event:{type:'turn/end',data:{reason:{kind:'completed'}}}}]}),create:async r=>{id=r.sessionId;return{sessionId:id}},prompt:async r=>{request=r;return{accepted:true}},wait:async()=>({reason:'idle',state:{cursor:3},output:{records:[{event:{data:{content:[{type:'text',text:'result'}]}}}]}})};
 const execute=createDshExecutor({controller,cwd:'/tmp',agentPreset:'minimal'});
 const result=await execute({id:'event-1',task:{title:'test'}});
 assert.equal(result.text,'result');assert.equal(request.requestId,id);assert.equal(request.sessionId,id);
});
test('minted replacement identity rejects duplicate execution',async()=>{
 const controller={events:async()=>({records:[{event:{type:'turn/end',data:{reason:{kind:'completed'}}}}]}),create:async()=>({sessionId:'new-id'}),prompt:async()=>assert.fail('must not prompt'),wait:async()=>{}};
 await assert.rejects(createDshExecutor({controller,cwd:'/tmp'})({id:'one'}),{code:'execution-unknown'});
});
test('input-required or missing assistant output is not success',async()=>{
 const controller={events:async()=>({records:[{event:{type:'turn/end',data:{reason:{kind:'completed'}}}}]}),create:async r=>({sessionId:r.sessionId}),prompt:async()=>{},wait:async()=>({reason:'input-required'})};
 await assert.rejects(createDshExecutor({controller,cwd:'/tmp'})({id:'one'}),{code:'execution-unknown'});
});
