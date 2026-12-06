#!/usr/bin/env node
import {resolve} from 'node:path';
const [action,target,...flags]=process.argv.slice(2);
if(!['inspect','verify','character'].includes(action)||!target){
 console.log('Usage: node cli.mjs inspect DIRECTORY | verify DIRECTORY [--allow-code] [--version=EXACT] [--probe=EXPORT] | character DIRECTORY');
 process.exitCode=2;
}else{
 try{
  let result;const directory=resolve(target);
  if(action==='character'){
   const {auditCharacterPack}=await import('./characters/index.js');result=await auditCharacterPack({root:directory});
  }else{
   const {inspectPackage,runCompatibility}=await import('./compatibility/index.js');
   const version=flags.find(x=>x.startsWith('--version='))?.slice(10);
   if(action==='inspect')result=await inspectPackage(directory,{expectedVersion:version});
   else{
    const exportName=flags.find(x=>x.startsWith('--probe='))?.slice(8);
    result=await runCompatibility({packageSpec:directory,expectedVersion:version,allowExternalCodeExecution:flags.includes('--allow-code'),...exportName?{probe:{exportName,args:[]}}:{}});
   }
  }
  console.log(JSON.stringify(result,null,2));
 }catch(error){console.error(JSON.stringify({error:{code:error.code||'operation-failed',message:error.message}}));process.exitCode=1;}
}
