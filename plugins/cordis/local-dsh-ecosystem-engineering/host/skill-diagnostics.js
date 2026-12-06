import { FileSystemSkillProvider } from '@deepseek-ai/dsh-skill-filesystem';
import { resolve } from 'node:path';

function cancellableFs(fs,signal){
 if(!fs||!signal)return fs;
 let operations=0;
 return new Proxy(fs,{get(target,key){const value=Reflect.get(target,key,target);if(typeof value!=='function')return value;return(...args)=>{
  signal.throwIfAborted();
  if(++operations>20000)throw new Error('diagnostic filesystem operation budget exceeded');
  const result=Reflect.apply(value,target,args);
  if(!result||typeof result.then!=='function')return result;
  return new Promise((resolve,reject)=>{
   const abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});
   Promise.resolve(result).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
   if(signal.aborted)abort();
  });
 };}});
}

export async function diagnoseSkills({ ctx, roots = [], registry, cwd, scope, signal, limit = 100, offset = 0, probeName }) {
  if (!Array.isArray(roots) || roots.length > 16 || roots.some(r => typeof r !== 'string' || !r.trim())) throw new TypeError('roots must contain at most 16 paths');
  if (!Number.isInteger(limit) || limit < 1 || limit > 200 || !Number.isInteger(offset) || offset < 0) throw new TypeError('invalid pagination');
  signal?.throwIfAborted();
  const warnings = [];
  const controller = new AbortController();
  const scopedFs=cancellableFs(ctx?.get?.('fs'),signal);
  const pc = { get: key => key==='fs'?scopedFs:ctx?.get?.(key), logger: { warn: m => {
    if(warnings.length>=200)return;
    const text=String(m);
    const reason=['invalid YAML frontmatter','missing YAML frontmatter','frontmatter requires name and description','invalid skill name','invalid invocation frontmatter','failed to follow symbolic link'].find(r=>text.includes(r))??'discovery or file read failed';
    const marker=text.indexOf(' ignored:');
    const path=marker>0?text.slice(0,marker).replaceAll(String.fromCharCode(10),' ').slice(0,400):'skill root';
    warnings.push(path+': '+reason+' [source detail omitted]');
  } } };
  const provider = new FileSystemSkillProvider(pc, {signal:controller.signal,invalidate(){}}, {includeDefaultRoots:false,customSkillDirs:roots.map(r=>resolve(cwd||process.cwd(),r)),watch:false,providerName:'ecosystem-diagnostic'});
  let observation;
  try { observation=await provider.list({cwd,signal}); } finally { controller.abort();await provider.dispose(); }
  const candidates=Array.isArray(observation)?observation:observation.candidates;
  const diskComplete=Array.isArray(observation)||observation.complete===true;
  let snapshot=null,runtimeError=null;
  try { if(registry) snapshot=await registry.snapshot({cwd,scope,signal}); }
  catch(error) { signal?.throwIfAborted();runtimeError={code:'registry-unavailable'}; }
  const live=new Map((snapshot?.skills||[]).map(s=>[s.name,s]));
  const rows=candidates.map(c=>{
    const active=live.get(c.name);let status='runtime-unknown';
    if(snapshot) {
      if(!active) status=snapshot.complete?'not-in-view':'absence-unknown';
      else if(active.path&&c.path&&resolve(active.path)!==resolve(c.path)) status='shadowed';
      else status=active.invocation?.modelInvocable===false?'user-only':'model-visible';
    }
    return {name:c.name,path:c.path,invocation:c.invocation,status,runtimeProvider:active?.provider??null};
  });
  let probe=null;
  if(probeName) {
    if(typeof probeName!=='string'||probeName.length>64) throw new TypeError('invalid probeName');
    if(!registry) probe={status:'runtime-unknown'};
    else try {
      const d=await registry.get(probeName,{cwd,scope,signal});
      probe={status:d?'loadable':snapshot?.complete?'not-loadable':'unknown',name:probeName,provider:d?.provider??null,path:d?.path??null};
    }catch(error){signal?.throwIfAborted();probe={status:'load-failed',name:probeName};}
  }
  return {schemaVersion:1,observedAt:new Date().toISOString(),view:scope?'calling-agent':'host',diskComplete,runtimeComplete:snapshot?.complete??null,runtimeError,runtimeTotal:snapshot?.skills.length??null,runtimeEntries:(snapshot?.skills||[]).slice(offset,offset+limit).map(s=>({name:s.name,path:s.path??null,provider:s.provider,invocation:s.invocation})),warnings,total:rows.length,offset,limit,entries:rows.slice(offset,offset+limit),probe,limits:['Only explicit disk roots scanned.','Visibility does not prove invocation.','No Skill body returned or executed.','Host view is not Agent preset view.']};
}
