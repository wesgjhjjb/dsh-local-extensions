import {lstat,realpath} from 'node:fs/promises';
import {resolve} from 'node:path';

// Content and directory reads always go through the calling Agent filesystem.
// Node metadata is used only after provider authorization, to preserve symlink/mode checks.
export function createAuditIo(ctx,exec={}){
 if(!exec.agent)return undefined;
 const fs=exec.agent.ctx?.get('fs');
 if(!fs||typeof fs.processPathFromHostPath!=='function'||typeof fs.readBytes!=='function')throw new Error('Local Agent filesystem unavailable');
 const signal=exec.signal;
 async function target(path){
  signal?.throwIfAborted();
  const mapped=fs.processPathFromHostPath(resolve(path));
  if(mapped===undefined)throw new Error('Remote filesystem does not expose verified Host paths');
  const t=await fs.resolve(mapped,{signal});
  if(resolve(fs.processPath(t))!==resolve(path))throw new Error('Path alias or symlink cannot be audited through this Host adapter');
  return t;
 }
 return {
  async lstat(path){await fs.stat(await target(path),signal);return lstat(path);},
  async realpath(path){await target(path);return realpath(path);},
  async readdir(path){return(await fs.listDir(await target(path),signal)).map(e=>e.name);},
  async readFile(path,options={}){
   const bytes=await fs.readBytes(await target(path),signal,Math.min(options.maxBytes??67108864,67108864));
   return Buffer.from(bytes);
  }
 };
}
