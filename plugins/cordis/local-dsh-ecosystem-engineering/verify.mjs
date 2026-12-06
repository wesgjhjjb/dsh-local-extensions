import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
const root=dirname(fileURLToPath(import.meta.url));
const output=process.env.ECOSYSTEM_VERIFY_OUTPUT?resolve(process.env.ECOSYSTEM_VERIFY_OUTPUT):join(root,'.artifacts','verification');
const tests=[];
async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){if(['node_modules','.git','evidence','.artifacts'].includes(entry.name)||join(dir,entry.name)===output)continue;const path=join(dir,entry.name);if(entry.isDirectory())await walk(path);else if(entry.name.endsWith('.test.js'))tests.push(path);}}
await walk(root);
if(!tests.length)throw new Error('No verification tests discovered');
const startedAt=new Date().toISOString();
const result=await new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,['--test','--test-reporter=tap',...tests.sort()],{cwd:root,stdio:['ignore','pipe','pipe'],shell:false});
 let log='';child.stdout.on('data',x=>{log+=x;process.stdout.write(x)});child.stderr.on('data',x=>{log+=x;process.stderr.write(x)});child.on('error',reject);child.on('close',(code,signal)=>resolve({code,signal,log}));
});
await mkdir(output,{recursive:true});
await writeFile(join(output,'tests.tap'),result.log);
const passed=result.log.split(String.fromCharCode(10)).findLast(l=>l.startsWith('# pass '));
await writeFile(join(output,'verification.json'),JSON.stringify({schemaVersion:1,startedAt,finishedAt:new Date().toISOString(),node:process.version,platform:process.platform,arch:process.arch,testFiles:tests.map(x=>x.slice(root.length+1)),passed,exitCode:result.code,signal:result.signal,limitations:['Third-party production GitLab credentials not configured.','Phone UI and non-Linux platforms require target validation.','Subprocess isolation is not an OS security sandbox.']},null,2));
if(result.code!==0)process.exitCode=1;
