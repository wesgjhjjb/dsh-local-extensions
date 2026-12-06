import {spawn} from 'node:child_process';
import {readFile,mkdir,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';
const directory=dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2);
if(args.length===1&&['--help','-h'].includes(args[0])){
 console.log('Usage: node install.mjs [profile=web]');
 console.log('Prepare an archive and register its package with the DSH CLI.');
 console.log('For bundle selection/activation use plugin_manager action=install_bundle and check its application receipt.');
 process.exit(0);
}
if(args.length>1)throw new Error('Expected at most one profile name');
const profile=args[0]||'web';
if(!/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(profile))throw new Error('Invalid profile name');
const home=process.env.DSH_HOME||join(homedir(),'.dsh');
const baseline=join(home,'backups','ecosystem-'+Date.now());
await mkdir(baseline,{recursive:true});
for(const file of ['package.json','pnpm-lock.yaml','cordis.patch.yml']){
 try{await copyFile(join(home,'profiles',profile,file),join(baseline,file));}
 catch(e){if(e.code!=='ENOENT')throw e;}
}
const manifest=JSON.parse(await readFile(join(directory,'package.json'),'utf8'));
const packCode=await new Promise((resolve,reject)=>{const p=spawn('npm',['pack','--ignore-scripts','--pack-destination',baseline],{cwd:directory,stdio:'inherit',shell:false});p.on('error',reject);p.on('close',resolve);});
if(packCode!==0)throw new Error('Package creation failed');
const archive=join(baseline,manifest.name.replace(/^@/,'').replaceAll('/','-')+'-'+manifest.version+'.tgz');
const code=await new Promise((resolve,reject)=>{const p=spawn('dsh',['plugin','--profile',profile,'add',archive],{stdio:'inherit',shell:false});p.on('error',reject);p.on('close',resolve);});
if(code!==0)throw new Error('Installation failed with exit '+code+'; baseline preserved at '+baseline);
console.log('Package registered. Baseline: '+baseline);
console.log('CLI registration does not select or activate the bundle. Use plugin_manager action=install_bundle with this package directory and check application/warnings.');
