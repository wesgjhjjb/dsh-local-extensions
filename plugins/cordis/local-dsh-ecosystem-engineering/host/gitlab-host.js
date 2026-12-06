import {createServer} from 'node:http';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createDshExecutor,dshSessionIdFor} from './dsh-executor.js';

export async function applyGitlab(ctx,config={}){
 let bridge=null,server=null,address=null;
 const options=config.gitlab??{};
 if(options.enabled===true){
  const controller=ctx.get('sessionController');
  if(!controller)throw new Error('GitLab bridge requires sessionController');
  const webhookSecret=process.env[options.webhookSecretEnv||'DSH_GITLAB_WEBHOOK_SECRET'];
  const apiToken=process.env[options.apiTokenEnv||'DSH_GITLAB_API_TOKEN'];
  if(!webhookSecret)throw new Error('GitLab webhook secret env is required');
  if(!options.cwd||!Array.isArray(options.allowedProjectIds)||!Array.isArray(options.allowedUserIds))throw new Error('GitLab cwd, allowedProjectIds and allowedUserIds required');
  const {createBridge}=await import('../gitlab/index.js');
  bridge=await createBridge({stateDir:options.stateDir||join(process.env.DSH_HOME||join(homedir(),'.dsh'),'data','ecosystem-engineering','gitlab'),webhookSecret,apiToken,allowedProjectIds:options.allowedProjectIds,allowedUserIds:options.allowedUserIds,commandPrefix:options.commandPrefix||'/dsh',gitlabUrl:options.url,allowOutbound:options.allowOutbound===true,sessionIdFor:dshSessionIdFor,executionTimeoutMs:options.timeoutMs||60000,execute:createDshExecutor({controller,cwd:options.cwd,agentPreset:options.agentPreset,timeoutMs:options.timeoutMs||60000})});
  ctx.effect(()=>async()=>{await bridge.close();if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}});
  if(options.port!==undefined){
   if(!Number.isInteger(options.port)||options.port<0||options.port>65535)throw new Error('Invalid GitLab listen port');
   server=createServer((req,res)=>{Promise.resolve(bridge.handleWebhook(req,res)).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end();});});
   server.requestTimeout=15000;server.headersTimeout=10000;
   await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(options.port,options.host||'127.0.0.1',()=>{server.off('error',reject);resolve();});});
   address=server.address();
  }
  if(options.autoRun===true)await bridge.start();
 }
 const operate=async(args,exec={})=>{
  if(!bridge)return {enabled:false,reason:'GitLab not configured',requires:['webhook secret env','project and user allowlists','explicit cwd and optional endpoint']};
  switch(args.action){
   case 'status':return{enabled:true,address,autoRun:options.autoRun===true,outboundEnabled:options.allowOutbound===true};
   case 'list':return{jobs:(await bridge.listJobs()).map(j=>({id:j.id,status:j.status,projectId:j.projectId,issueIid:j.issueIid,attempts:j.attempts,execution:j.execution??null,delivery:j.delivery}))};
   case 'runNext':return{result:(await bridge.runNext({signal:exec.signal}))??null};
   case 'retry':if(typeof args.id!=='string')throw new Error('id required');return{result:(await bridge.retryJob(args.id))??null};
   default:throw new Error('Unknown GitLab action');
  }
 };
 ctx.provide('ecosystemGitlab',{operate});
 ctx.effect(()=>ctx.tools.register({name:'ecosystem_gitlab',description:'查询已配置的GitLab任务桥状态、队列，显式执行一个任务或重试可安全重试的任务。默认不开监听、不外发；未知执行结果须核对原会话。',parameters:{type:'object',properties:{action:{type:'string',enum:['status','list','runNext','retry']},id:{type:'string'}},required:['action'],additionalProperties:false},output:{schema:{type:'object',additionalProperties:true},render:(_a,v)=>[{type:'text',text:JSON.stringify(v)}]},execute:operate}));
}
