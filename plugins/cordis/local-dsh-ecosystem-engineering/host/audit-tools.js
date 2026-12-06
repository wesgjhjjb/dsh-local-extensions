import {realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {createAuditIo} from './audit-io.js';

export async function authorizedAuditPath(value,roots){
 if(typeof value!=='string'||!isAbsolute(value))throw new TypeError('An absolute local directory is required');
 const path=await realpath(value);
 for(const root of roots){
  const base=await realpath(root);const rel=relative(base,path);
  if(rel===''||(!rel.startsWith('..')&&!isAbsolute(rel)))return path;
 }
 throw new Error('Directory is outside configured auditRoots. Configure an explicit audit root or use the local CLI.');
}
export function applyAuditTools(ctx,config={}){
 const roots=config.auditRoots??[];
 if(!Array.isArray(roots)||roots.some(r=>typeof r!=='string'||!isAbsolute(r)))throw new TypeError('auditRoots must be absolute local directories');
 const output={schema:{type:'object',additionalProperties:true},render:(_a,v)=>[{type:'text',text:JSON.stringify(v)}]};
 const directoryParameters={type:'object',properties:{directory:{type:'string',description:'Absolute directory within the operator-configured auditRoots.'}},required:['directory'],additionalProperties:false};
 ctx.effect(()=>ctx.tools.register({name:'ecosystem_package_inspect',description:'在配置明确授权的本地auditRoots内只读检查插件包清单与兼容性；不安装、不执行第三方代码。完整分阶段执行验货使用显式CLI命令。',parameters:directoryParameters,output,async execute(args,exec){
  exec?.signal?.throwIfAborted();const directory=await authorizedAuditPath(args.directory,roots);
  const {inspectPackage}=await import('../compatibility/index.js');return inspectPackage(directory,{fs:createAuditIo(ctx,exec)});
 }}));
 ctx.effect(()=>ctx.tools.register({name:'ecosystem_character_audit',description:'在配置明确授权的本地auditRoots内检查角色包格式、素材、动作映射和许可。仅检查已支持格式，不执行模型、不将许可未知当成可分享。',parameters:directoryParameters,output,async execute(args,exec){
  exec?.signal?.throwIfAborted();const root=await authorizedAuditPath(args.directory,roots);
  const {auditCharacterPack}=await import('../characters/index.js');return auditCharacterPack({root,signal:exec?.signal,io:createAuditIo(ctx,exec)});
 }}));
}
