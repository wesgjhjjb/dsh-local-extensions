import * as fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {validatePng} from './png.js';

export const DEFAULT_LIMITS = Object.freeze({maxJsonBytes:262144,maxFileBytes:8388608,maxTotalBytes:50331648,maxFiles:256,maxDepth:16});
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const whole = (v,min=1,max=4096) => Number.isInteger(v) && v>=min && v<=max;
const finite = v => typeof v==='number' && Number.isFinite(v);
const inside = (root,p) => p===root || p.startsWith(root+path.sep);
class AuditError extends Error { constructor(code,message){super(message);this.code=code;} }
const fail = (code,message) => {throw new AuditError(code,message);};
function relativePath(value) {
 if(typeof value!=='string'||!value||value.includes('\\')||value.includes('\0')||path.posix.isAbsolute(value)||/^[a-z][a-z0-9+.-]*:/i.test(value)||value.split('/').some(x=>!x||x==='.'||x==='..')) fail('unsafe-path','Expected a plain relative path without traversal, URI or backslash');
 return value;
}
function abort(signal){if(signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException('Audit aborted','AbortError');}

/** Read-only static audit. Caller must authorize root before invoking; no installation or rendering. */
export async function auditCharacterPack(options={}) {
 const {signal}=options; abort(signal);
 const rootInput=options.root ?? options.directory;
 if(typeof rootInput!=='string'||!path.isAbsolute(rootInput)) throw new TypeError('root (or directory) must be an absolute local directory');
 const limits={...DEFAULT_LIMITS,...options.limits};
 for(const [key,value] of Object.entries(limits)) if(!Object.hasOwn(DEFAULT_LIMITS,key)||!Number.isSafeInteger(value)||value<1||value>DEFAULT_LIMITS[key]) throw new TypeError('limits may only lower positive defaults: '+key);
 const io=options.io ?? fs;
 for(const name of ['lstat','realpath','readdir','readFile']) if(typeof io[name]!=='function') throw new TypeError('io.'+name+' is required');
 const result={schemaVersion:1,format:'unknown',ok:false,manifest:null,issues:[],assets:[],mappings:[],permissions:{requested:[],granted:[]},license:{status:'unknown',declared:null,redistribution:'unknown',layers:{code:'unknown',images:'unknown',characterDesign:'unknown'}},targets:[],runtimeVerified:false};
 const issue=(code,p,message,severity='error')=>result.issues.push({severity,code,path:p,message});
 const root=path.resolve(rootInput), inventory=new Map(), cache=new Map(); let total=0,entries=0;
 async function checked(p) {
  if(!inside(root,p)) fail('path-escape','Resolved path leaves pack directory');
  let current=path.parse(p).root;
  for(const part of p.slice(current.length).split(path.sep).filter(Boolean)) {current=path.join(current,part); const s=await io.lstat(current); if(s.isSymbolicLink()) fail('symlink','Symbolic links are not allowed, including ancestors');}
  const canonical=await io.realpath(p); if(!inside(root,canonical)) fail('path-escape','Canonical path leaves pack directory');
  return io.lstat(p);
 }
 async function walk(dir,depth=0) {
  abort(signal); if(depth>limits.maxDepth) fail('depth-limit','Pack directory is too deeply nested');
  const names=await io.readdir(dir); names.sort();
  for(const entry of names){
   abort(signal); if(++entries>limits.maxFiles) fail('file-count-limit','Pack has too many directory entries');
   const name=typeof entry==='string'?entry:entry.name; relativePath(name);
   const absolute=path.join(dir,name), rel=path.relative(root,absolute).split(path.sep).join('/');
   const s=await checked(absolute);
   if(s.isDirectory()) {await walk(absolute,depth+1);continue;}
   if(!s.isFile()) fail('special-file','Only regular files and directories are allowed');
   if(s.size>limits.maxFileBytes) fail('file-size-limit','File exceeds byte limit: '+rel);
   total+=s.size;if(total>limits.maxTotalBytes) fail('total-size-limit','Pack exceeds total byte limit');
   const asset={path:rel,bytes:s.size,kind:'uninspected',referenced:false,mode:s.mode&0o777,executable:Boolean(s.mode&0o111),worldWritable:Boolean(s.mode&0o002)};
   inventory.set(rel,asset);result.assets.push(asset);
   if(asset.executable) issue('executable-file',rel,'Data pack contains executable permission bits','warning');
   if(asset.worldWritable) issue('world-writable',rel,'File is writable by other users','warning');
   if(/\.(?:js|mjs|cjs|html?|sh|exe|dll|so)$/i.test(rel)) issue('active-content',rel,'Active content is present; this auditor never executes it','warning');
  }
 }
 async function read(rel,json=false) {
  abort(signal);relativePath(rel);
  const absolute=path.resolve(root,rel); const s=await checked(absolute);
  if(!s.isFile()) fail('not-file','Referenced resource is not a regular file');
  const max=json?limits.maxJsonBytes:limits.maxFileBytes;
  if(s.size>max) fail(json?'json-size-limit':'file-size-limit','Resource exceeds byte limit');
  if(cache.has(rel)) {const b=cache.get(rel);if(b.length>max) fail('json-size-limit','JSON exceeds limit');return b;}
  let b;
  if(io===fs){
   const handle=await fs.open(absolute,constants.O_RDONLY|constants.O_NOFOLLOW);
   try {const stat=await handle.stat();if(!stat.isFile()||stat.size>max) fail('file-size-limit','Resource changed or exceeds byte limit');
    const buffer=Buffer.alloc(max+1);let offset=0;
    while(offset<buffer.length){abort(signal);const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,null);if(!bytesRead)break;offset+=bytesRead;}
    if(offset>max) fail('file-size-limit','Resource exceeds byte limit');b=buffer.subarray(0,offset);
   }finally{await handle.close();}
  } else b=Buffer.from(await io.readFile(absolute,{signal,maxBytes:max}));
  if(b.length>max) fail(json?'json-size-limit':'file-size-limit','Resource exceeds byte limit');
  if(b.length!==s.size) fail('file-changed','Resource changed during audit');
  cache.set(rel,b);const a=inventory.get(rel);if(a)a.referenced=true;
  return b;
 }
 async function json(rel){const b=await read(rel,true);const a=inventory.get(rel);if(a)a.kind='json';try {const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));if(!object(value))fail('json-object','Expected JSON object');return value;}catch(e){if(e instanceof AuditError)throw e;fail('bad-json','Invalid UTF-8 JSON');}}
 async function attempt(p,fn){try{return await fn();}catch(e){abort(signal);issue(e.code??'io-error',p,e instanceof AuditError?e.message:'Cannot safely read resource ('+(e.code??'unknown')+')');return null;}}
 async function resource(rel,kind){return attempt(rel,async()=>{const b=await read(rel,kind==='json');const a=inventory.get(rel);if(a)a.kind=kind;return b;});}
 function rights(m){const declared=typeof m.license==='string'&&m.license.trim()?m.license.trim():null;result.license.declared=declared;result.license.status=declared&&!/^(unknown|unspecified|未知)$/i.test(declared)?'declared':'unknown';issue('rights-unverified',result.manifest,'A manifest license is a claim, not proof of image, code or character rights; redistribution remains unknown','warning');}
 function mapped(source,target,names){if(typeof target!=='string'||!names.has(target))issue('mapping-target',source,'Mapping references an unknown resource');else result.mappings.push({source,target,status:'resource-present'});}
 async function pet(m){
  if(m.schema!==1)issue('pet-schema',result.manifest,'Only pet schema 1 is supported');
  if(typeof m.id!=='string'||!m.id.trim()||m.id.length>120)issue('pet-id','id','Expected a nonempty ID of at most 120 characters');
  for(const key of ['reactions','tiers','bonus','roam','sleep','timings'])if(m[key]!==undefined&&!object(m[key]))issue('pet-container',key,'Expected an object');
  const scale=m.scale??1;
  if(!whole(scale))issue('pet-scale','scale','Expected an integer scale from 1 to 4096');
  if(!object(m.canvas)||!whole(m.canvas.w,1,1<<30)||!whole(m.canvas.h,1,1<<30))issue('pet-canvas','canvas','Expected positive integer canvas dimensions');
  if(!object(m.contentBox)||!['x','y','w','h'].every(k=>finite(m.contentBox[k]))||m.contentBox.w<=0||m.contentBox.h<=0)issue('pet-content-box','contentBox','Expected finite positive content box');
  if(!object(m.animations)||!Object.keys(m.animations).length){issue('pet-animations','animations','Expected nonempty animations');return;}
  const names=new Set(Object.keys(m.animations)), sheets=new Map();
  for(const [name,a] of Object.entries(m.animations)){
   if(!object(a)){issue('pet-animation',name,'Expected animation object');continue;}
   if(!['frameW','frameH','cols'].every(k=>whole(a[k])))issue('pet-frame-size',name,'Expected positive integer frame sizes and columns');
   if(!object(a.box)||!['w','h'].every(k=>finite(a.box[k])&&a.box[k]>0)||Math.trunc(Math.fround(Math.fround(a.box.w)*Math.fround(scale)))!==a.frameW||Math.trunc(Math.fround(Math.fround(a.box.h)*Math.fround(scale)))!==a.frameH)issue('pet-cell',name,'frame dimensions must equal truncated Float box × scale');
   if(!Array.isArray(a.frames)||!a.frames.length||a.frames.some(f=>!object(f)||!whole(f.i,0,1<<30)||!whole(f.ms,1,1<<30)))issue('pet-frames',name,'Expected frame indices and positive durations');
   if(typeof a.sheet!=='string'||a.sheet.startsWith('.')||a.sheet.includes('/')||a.sheet.includes('\\')||!a.sheet.toLowerCase().endsWith('.png')){issue('pet-sheet-name',name,'Pet sheets must be flat PNG filenames');continue;}
   if(!sheets.has(a.sheet)){
    const b=await resource(a.sheet,'png');if(b){const p=validatePng(b);sheets.set(a.sheet,p);for(const error of p.errors)issue(error,a.sheet,'PNG structural validation failed');}
   }
   const p=sheets.get(a.sheet);
   if(p&&whole(a.frameW)&&whole(a.frameH)&&whole(a.cols)&&Array.isArray(a.frames))for(const f of a.frames)if(whole(f?.i,0,1<<30)&&((f.i%a.cols+1)*a.frameW>p.width||(Math.floor(f.i/a.cols)+1)*a.frameH>p.height))issue('pet-sheet-bounds',name,'Frame index or column layout exceeds PNG dimensions');
  }
  if(sheets.size>64)issue('pet-sheet-count','animations','At most 64 sheets supported');
  if(!object(m.states)||!Array.isArray(m.states.idle)||!m.states.idle.length)issue('pet-idle','states.idle','A nonempty idle state is required');
  for(const [key,values] of Object.entries(object(m.states)?m.states:{})){if(!Array.isArray(values)||!values.length)issue('pet-state',key,'State must be a nonempty animation list');else for(const n of values)mapped('states.'+key,n,names);}
  for(const [key,value] of Object.entries(object(m.reactions)?m.reactions:{})){
   if(Array.isArray(value)){if(!value.length)issue('pet-reaction',key,'Reaction list must not be empty');issue('legacy-reactions',key,'Older app versions reject reaction arrays','warning');for(const n of value)mapped('reactions.'+key,n,names);}else mapped('reactions.'+key,value,names);
  }
  for(const [key,values] of Object.entries(object(m.tiers)?m.tiers:{})){if(!Array.isArray(values))issue('pet-tiers',key,'Expected tier array');else for(const v of values)mapped('tiers.'+key,v?.anim,names);}
  const pool=Array.isArray(m.idlePool)?m.idlePool:m.idlePool?.anims;
  if(pool!==undefined){if(!Array.isArray(pool))issue('pet-idle-pool','idlePool','Expected idle pool array');else for(const v of pool)mapped('idlePool',v?.anim,names);}
  for(const [key,v] of Object.entries(object(m.bonus)?m.bonus:{})){if(!Array.isArray(v?.anims))issue('pet-bonus',key,'Expected bonus animations');else for(const n of v.anims)mapped('bonus.'+key,n,names);}
  if(m.roam?.anim!==undefined)mapped('roam',m.roam.anim,names);
 }
 try {
  const rootStat=await checked(root);if(!rootStat.isDirectory())fail('not-directory','root is not a directory');
  await walk(root);
  let manifest=options.manifest;
  const format=options.format??'auto';if(!['auto','dsh-go-pet-v1','live2d-model3'].includes(format))fail('unsupported-format','Requested format is unsupported');
  if(manifest)relativePath(manifest);
  if(!manifest){
   const candidates=[...inventory.keys()].filter(p=>p.endsWith('.model3.json'));
   if(format==='dsh-go-pet-v1')manifest='pack.json';
   else if(format==='live2d-model3') {if(candidates.length!==1)fail('manifest-ambiguous','Expected exactly one model3 manifest');manifest=candidates[0];}
   else if(inventory.has('pack.json')&&candidates.length)fail('manifest-ambiguous','Both pet and Live2D manifests present; select explicitly');
   else if(inventory.has('pack.json'))manifest='pack.json';
   else if(candidates.length===1)manifest=candidates[0];
   else fail(candidates.length?'manifest-ambiguous':'manifest-missing','Expected pack.json or one model3 manifest');
  }
  result.manifest=manifest;const m=await json(manifest);
  result.format=format==='auto'?(manifest.endsWith('.model3.json')?'live2d-model3':m.schema===1?'dsh-go-pet-v1':'unknown'):format;
  rights(m);
  if(m.permissions!==undefined){result.permissions.requested=m.permissions;issue('pack-permissions','permissions','Character data does not grant runtime or OS permissions','warning');}
  if(result.format==='dsh-go-pet-v1')await pet(m);
  else if(result.format==='live2d-model3')await live2d(m,{result,issue,json,read,resource,inventory,attempt,mapped});
  else issue('unsupported-format',manifest,'Manifest does not match a supported character format');
 }catch(e){abort(signal);issue(e.code??'io-error',result.manifest??'.',e instanceof AuditError?e.message:'Cannot safely inspect pack ('+(e.code??'unknown')+')');}
 result.ok=!result.issues.some(x=>x.severity==='error');
 const petFormat=result.format==='dsh-go-pet-v1',live=result.format==='live2d-model3';
 result.targets=[
  {target:'dsh-go-pet',status:petFormat?(result.ok?'static-checked':'incompatible'):'unsupported',reasons:[petFormat?'Mirrored schema-1 and PNG checks; import on phone still required':'Not a sprite pet pack']},
  {target:'dsh-go-pet-legacy',status:petFormat?(result.ok&&!result.issues.some(x=>x.code==='legacy-reactions')?'static-checked':'incompatible'):'unsupported',reasons:['Legacy reactions require plain strings']},
  {target:'dsh-go-companion',status:live?(result.ok?'unknown':'incompatible'):'unsupported',reasons:[live?'model3 references checked; Core, adapter effects and app import unverified':'A pet pack is not a Live2D character']},
  {target:'harness-web',status:'unknown',reasons:['No character renderer contract verified for Harness Web']}
 ];
 return result;
}

async function live2d(m,ctx){
 const {result,issue,json,resource,inventory,attempt}=ctx;
 const base=path.posix.dirname(result.manifest);
 const refPath=value=>{relativePath(value);return base==='.'?value:base+'/'+value;};
 async function ref(value,kind,check){return attempt(typeof value==='string'?value:'FileReferences',async()=>{const rel=refPath(value);const data=kind==='json'?await json(rel):await resource(rel,kind);if(data&&check)check(data,rel);return data;});}
 if(m.Version!==3)issue('live2d-version',result.manifest,'Only model3 Version 3 is supported');
 if(!object(m.FileReferences)){issue('live2d-references',result.manifest,'Expected FileReferences object');return;}
 const f=m.FileReferences;
 await ref(f.Moc,'moc3',(b,p)=>{if(b.length<5||b.subarray(0,4).toString('ascii')!=='MOC3')issue('moc3-header',p,'Missing Cubism MOC3 header');});
 if(!Array.isArray(f.Textures)||!f.Textures.length)issue('live2d-textures','FileReferences.Textures','Expected at least one PNG texture');
 else for(const texture of f.Textures)await ref(texture,'png',(b,p)=>{const png=validatePng(b);for(const code of png.errors)issue(code,p,'Texture PNG failed bounded structural checks');});
 for(const key of ['Physics','Pose','DisplayInfo','UserData'])if(f[key]!==undefined)await ref(f[key],'json');
 for(const key of Object.keys(f))if(!['Moc','Textures','Physics','Pose','DisplayInfo','UserData','Expressions','Motions'].includes(key))issue('live2d-reference-unknown','FileReferences.'+key,'Unknown reference field has not been interpreted','warning');
 const expressions=new Set(),motions=new Set();
 if(f.Expressions!==undefined&&!Array.isArray(f.Expressions))issue('live2d-expressions','FileReferences.Expressions','Expected expression array');
 else for(const e of f.Expressions??[]){
  if(!object(e)||typeof e.Name!=='string'||!e.Name){issue('live2d-expression','Expressions','Expected named expression');continue;}
  if(expressions.has(e.Name))issue('live2d-expression-duplicate',e.Name,'Duplicate expression name');
  const data=await ref(e.File,'json',(v,p)=>{if(v.Type!=='Live2D Expression'||!Array.isArray(v.Parameters))issue('expression-schema',p,'Expected Cubism expression Parameters');});
  if(data)expressions.add(e.Name);
 }
 if(f.Motions!==undefined&&!object(f.Motions))issue('live2d-motions','FileReferences.Motions','Expected motion group object');
 else for(const [group,items] of Object.entries(f.Motions??{})){
  if(!Array.isArray(items)){issue('live2d-motion-group',group,'Expected motion array');continue;}
  for(const item of items){if(!object(item)){issue('live2d-motion',group,'Expected motion object');continue;}
   const data=await ref(item.File,'json',(v,p)=>{if(v.Version!==3||!object(v.Meta)||!Array.isArray(v.Curves))issue('motion-schema',p,'Expected Cubism motion3 Version, Meta and Curves');});
   if(data)motions.add(item.File);
   if(item.Sound!==undefined)await ref(item.Sound,'audio');
  }
 }
 issue('moc-runtime-unverified',result.manifest,'MOC3 header and references cannot prove Core version support, model integrity, parameters or visual effects','warning');
 const adapterCandidates=[...new Set([base==='.'?'adapter.json':base+'/adapter.json','character/adapter.json'])].filter(p=>inventory.has(p));
 if(adapterCandidates.length>1)issue('adapter-ambiguous','adapter.json','Multiple adapter candidates found');
 if(adapterCandidates.length===1){
  const p=adapterCandidates[0],a=await attempt(p,()=>json(p));if(!a)return;
  if(a.adapter!==undefined&&a.adapter!==1)issue('adapter-version',p,'adapter can only be 1');
  const allowed=new Set(['adapter','moc','params','emotions','actions','zones','tail','notes']);
  for(const key of Object.keys(a))if(!allowed.has(key))issue('adapter-field',p+'.'+key,'Field is outside the current companion adapter contract');
  if(a.notes!==undefined&&(typeof a.notes!=='string'||[...a.notes].length>60))issue('adapter-notes',p,'notes must contain at most 60 Unicode characters');
  const emotions=new Set(['calm','happy','shy','sad','angry','surprised','confused','smug','sleepy','worried']);
  const actions=new Set(['nod','nodSmall','shake','tilt','tiltLeft','lookUp','recoil','duck','sway','stretch','yawn','wave']);
  for(const [kind,keys,resources,field] of [['emotions',emotions,expressions,'expression'],['actions',actions,motions,'motion']]){
   if(a[kind]!==undefined&&!object(a[kind])){issue('adapter-mappings',p+'.'+kind,'Expected mapping object');continue;}
   for(const [name,value] of Object.entries(a[kind]??{})){
    if(!keys.has(name)||!object(value)){issue('adapter-mapping-key',p+'.'+kind+'.'+name,'Unknown action or emotion or invalid mapping');continue;}
    const target=value[field];
    if(target!==undefined){if(typeof target!=='string'||!resources.has(target))issue('adapter-resource',p+'.'+kind+'.'+name,'Resource not found in model3 declarations');else result.mappings.push({source:kind+'.'+name,target,status:'effect-unverified'});}
    if(value.face!==undefined){if(!object(value.face)||Object.entries(value.face).some(([k,v])=>!finite(v)||['ParamEyeLOpen','ParamEyeROpen'].includes(k)))issue('adapter-face',p+'.'+name,'Face must contain finite deltas and cannot override eye-open channels');issue('adapter-face-unverified',p+'.'+name,'Vocabulary and post-replacement parameter coverage require an App report','warning');}
    for(const key of Object.keys(value))if(![field,...(kind==='emotions'?['face']:[])].includes(key))issue('adapter-mapping-field',p+'.'+name,'Unknown mapping field');
   }
  }
  if(a.params!==undefined){
   if(!object(a.params))issue('adapter-params',p,'Expected params object');
   else for(const [name,value] of Object.entries(a.params)){
    const ids=Array.isArray(value?.id)?value.id:[value?.id];
    if(!object(value)||value.scale===null||value.offset===null||!ids.length||ids.some(id=>typeof id!=='string'||!id)||!finite(value.scale??1)||(value.scale??1)===0||Math.abs(value.scale??1)>1000||!finite(value.offset??0)||Math.abs(value.offset??0)>1000)issue('adapter-param',p+'.params.'+name,'Invalid parameter ID or affine coefficient');
   }
  }
  issue('adapter-effects-unverified',p,'Resource names are not verifiedEffects evidence. App checker, MOC fingerprint, parameter whitelist, zones and effects remain unverified','warning');
 }
}
