import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditCharacterPack} from '../index.js';
const tempRoot = fileURLToPath(new URL('./.tmp/', import.meta.url));
async function fixture(t) {
  await mkdir(tempRoot,{recursive:true});
  const root=await mkdtemp(path.join(tempRoot,'pack-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const manifest={schema:1,id:'sample',name:'Sample',canvas:{w:1,h:1},contentBox:{x:0,y:0,w:1,h:1},scale:1,
    animations:{idle:{sheet:'idle.png',frameW:1,frameH:1,cols:1,box:{x:0,y:0,w:1,h:1},frames:[{i:0,ms:100}]}},states:{idle:['idle']},reactions:{tapLeft:'idle'}};
  await writeFile(path.join(root,'pack.json'),JSON.stringify(manifest));
  await writeFile(path.join(root,'idle.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=','base64'));
  return {root,manifest,save:()=>writeFile(path.join(root,'pack.json'),JSON.stringify(manifest))};
}
test('audits real pet files without promoting unknown rights or runtime verification',async t=>{
 const {root}=await fixture(t); const r=await auditCharacterPack({root});
 assert.equal(r.ok,true,JSON.stringify(r.issues)); assert.equal(r.format,'dsh-go-pet-v1');
 assert.equal(r.license.status,'unknown'); assert.equal(r.license.redistribution,'unknown');
 assert.equal(r.runtimeVerified,false); assert.equal(r.assets.find(a=>a.path==='idle.png').kind,'png');
 assert.equal(r.mappings.find(m=>m.source==='states.idle').target,'idle');
 assert.equal(r.targets.find(x=>x.target==='dsh-go-pet').status,'static-checked');
});
test('audits nested model3 references without claiming runtime or effect compatibility',async t=>{
 const {root}=await fixture(t); await rm(path.join(root,'pack.json')); await mkdir(path.join(root,'model'));
 await writeFile(path.join(root,'model','avatar.model3.json'),JSON.stringify({Version:3,FileReferences:{Moc:'avatar.moc3',Textures:['../idle.png'],Expressions:[{Name:'Smile',File:'smile.exp3.json'}],Motions:{Idle:[{File:'idle.motion3.json'}]}}}));
 await writeFile(path.join(root,'model','avatar.moc3'),Buffer.from([77,79,67,51,3]));
 await writeFile(path.join(root,'model','smile.exp3.json'),JSON.stringify({Type:'Live2D Expression',Parameters:[]}));
 await writeFile(path.join(root,'model','idle.motion3.json'),JSON.stringify({Version:3,Meta:{Duration:1,Fps:30,Loop:true},Curves:[]}));
 let r=await auditCharacterPack({root}); assert.equal(r.ok,false); assert.ok(r.issues.some(x=>x.code==='unsafe-path'));
 const m={Version:3,FileReferences:{Moc:'avatar.moc3',Textures:['texture.png'],Expressions:[{Name:'Smile',File:'smile.exp3.json'}],Motions:{Idle:[{File:'idle.motion3.json'}]}}};
 const {readFile}=await import('node:fs/promises');await writeFile(path.join(root,'model','texture.png'),await readFile(path.join(root,'idle.png')));
 await writeFile(path.join(root,'model','avatar.model3.json'),JSON.stringify(m));
 r=await auditCharacterPack({root}); assert.equal(r.ok,true,JSON.stringify(r.issues));
 assert.equal(r.format,'live2d-model3');assert.equal(r.targets.find(x=>x.target==='dsh-go-companion').status,'unknown');
 assert.ok(r.assets.some(a=>a.path==='model/texture.png'&&a.referenced));
});

const has = (r,code)=>r.issues.some(x=>x.code===code);
const nativeFs=await import('node:fs/promises');
async function liveFixture(t){
 const f=await fixture(t);await rm(path.join(f.root,'pack.json'));
 const model={Version:3,FileReferences:{Moc:'model.moc3',Textures:['idle.png'],Expressions:[{Name:'Smile',File:'smile.exp3.json'}],Motions:{Idle:[{File:'idle.motion3.json'}]}}};
 await writeFile(path.join(f.root,'model.model3.json'),JSON.stringify(model));
 await writeFile(path.join(f.root,'model.moc3'),Buffer.from([77,79,67,51,3]));
 await writeFile(path.join(f.root,'smile.exp3.json'),JSON.stringify({Type:'Live2D Expression',Parameters:[]}));
 await writeFile(path.join(f.root,'idle.motion3.json'),JSON.stringify({Version:3,Meta:{Duration:1,Fps:30,Loop:true},Curves:[]}));
 return {...f,model,saveModel:()=>writeFile(path.join(f.root,'model.model3.json'),JSON.stringify(model))};
}
test('checks declared adapter actions and emotions but does not promote resource names to effect evidence',async t=>{
 const {root}=await liveFixture(t);const a={adapter:1,emotions:{happy:{expression:'Smile'}},actions:{wave:{motion:'idle.motion3.json'}}};
 await writeFile(path.join(root,'adapter.json'),JSON.stringify(a));let r=await auditCharacterPack({root});
 assert.equal(r.ok,true,JSON.stringify(r.issues));assert.deepEqual(r.mappings.map(x=>x.status),['effect-unverified','effect-unverified']);assert.ok(has(r,'adapter-effects-unverified'));
 a.emotions.happy.expression='Absent';await writeFile(path.join(root,'adapter.json'),JSON.stringify(a));r=await auditCharacterPack({root});assert.ok(has(r,'adapter-resource'));
 a.emotions.happy.expression='Smile';a.params={ParamAngleX:{id:'NativeAngle',scale:0}};a.framing={zoom:2};await writeFile(path.join(root,'adapter.json'),JSON.stringify(a));r=await auditCharacterPack({root});assert.ok(has(r,'adapter-param'));assert.ok(has(r,'adapter-field'));
});
test('finds bad JSON in referenced Live2D resources and validates MOC magic',async t=>{
 const {root}=await liveFixture(t);await writeFile(path.join(root,'smile.exp3.json'),'{bad');let r=await auditCharacterPack({root});assert.ok(has(r,'bad-json'));
 await writeFile(path.join(root,'model.moc3'),'wrong');r=await auditCharacterPack({root});assert.ok(has(r,'moc3-header'));
});
test('does not invent emotional mappings from file names',async t=>{
 const {root}=await liveFixture(t);const r=await auditCharacterPack({root});assert.equal(r.ok,true);assert.deepEqual(r.mappings,[]);assert.equal(r.runtimeVerified,false);
});
test('requires explicit selection for mixed formats and rejects unsupported manifests',async t=>{
 const {root}=await liveFixture(t);await writeFile(path.join(root,'pack.json'),JSON.stringify({schema:1}));let r=await auditCharacterPack({root});assert.ok(has(r,'manifest-ambiguous'));
 r=await auditCharacterPack({root,manifest:'model.model3.json'});assert.equal(r.ok,true);
 await rm(path.join(root,'model.model3.json'));await writeFile(path.join(root,'pack.json'),JSON.stringify({schema:2}));r=await auditCharacterPack({root});assert.ok(has(r,'unsupported-format'));
});
test('rejects root, internal and ancestor symlinks without following them',async t=>{
 const {root}=await fixture(t);const alias=root+'-alias';await nativeFs.symlink(root,alias);t.after(()=>rm(alias,{force:true}));
 assert.ok(has(await auditCharacterPack({root:alias}),'symlink'));
 await nativeFs.symlink('/etc/passwd',path.join(root,'extra.txt'));
 assert.ok(has(await auditCharacterPack({root}),'symlink'));
 await rm(path.join(root,'extra.txt'));await mkdir(path.join(root,'nested'));
 assert.ok(has(await auditCharacterPack({root:path.join(alias,'nested')}),'symlink'));
});
test('rejects unsafe sprite references and missing resources',async t=>{
 const {root,manifest,save}=await fixture(t);
 manifest.animations.idle.sheet='../idle.png';await save();assert.ok(has(await auditCharacterPack({root}),'pet-sheet-name'));
 manifest.animations.idle.sheet='absent.png';await save();assert.ok(has(await auditCharacterPack({root}),'ENOENT'));
});
test('rejects malformed and invalid UTF-8 JSON',async t=>{
 const {root}=await fixture(t);
 for(const data of ['{broken','[]',Buffer.from([0xff,0xfe])]){
  await writeFile(path.join(root,'pack.json'),data);const r=await auditCharacterPack({root});assert.equal(r.ok,false);assert.ok(has(r,'bad-json')||has(r,'json-object'));
 }
});
test('enforces JSON, per-file, total, entry-count and depth limits',async t=>{
 const {root}=await fixture(t);
 for(const [limits,code] of [[{maxJsonBytes:10},'json-size-limit'],[{maxFileBytes:20},'file-size-limit'],[{maxTotalBytes:30},'total-size-limit'],[{maxFiles:1},'file-count-limit']]){
  const r=await auditCharacterPack({root,limits});assert.ok(has(r,code),JSON.stringify(r));
 }
 await mkdir(path.join(root,'a','b'),{recursive:true});assert.ok(has(await auditCharacterPack({root,limits:{maxDepth:1}}),'depth-limit'));
 await assert.rejects(auditCharacterPack({root,limits:{maxJsonBytes:999999999}}),TypeError);
 await assert.rejects(auditCharacterPack({root,limits:{constructor:1}}),TypeError);
});
test('checks actual PNG CRC, truncated data and sheet frame bounds',async t=>{
 const {root,manifest,save}=await fixture(t);const file=path.join(root,'idle.png');const original=await nativeFs.readFile(file);
 const crcBroken=Buffer.from(original);crcBroken[29]^=1;await writeFile(file,crcBroken);
 assert.ok(has(await auditCharacterPack({root}),'png-crc'));
 await writeFile(file,Buffer.from('not png'));assert.ok(has(await auditCharacterPack({root}),'png-header'));
 await writeFile(file,original);manifest.animations.idle.frames[0].i=1;await save();assert.ok(has(await auditCharacterPack({root}),'pet-sheet-bounds'));
});
test('keeps declared license distinct from verified redistribution rights',async t=>{
 const {root,manifest,save}=await fixture(t);manifest.license='MIT';manifest.author='Someone';await save();
 const r=await auditCharacterPack({root});assert.equal(r.ok,true);assert.equal(r.license.status,'declared');assert.equal(r.license.declared,'MIT');assert.equal(r.license.redistribution,'unknown');assert.equal(r.license.layers.images,'unknown');
});
test('reports executable permissions and active content without executing anything',async t=>{
 const {root,manifest,save}=await fixture(t);await writeFile(path.join(root,'run.sh'),'exit 99');await nativeFs.chmod(path.join(root,'run.sh'),0o777);manifest.permissions=['network','shell'];await save();
 const r=await auditCharacterPack({root});assert.equal(r.ok,true);assert.ok(has(r,'active-content'));assert.ok(has(r,'executable-file'));assert.ok(has(r,'world-writable'));assert.deepEqual(r.permissions.granted,[]);
});
test('checks state and reaction references and reports legacy incompatibility',async t=>{
 const {root,manifest,save}=await fixture(t);manifest.reactions.tapLeft=['idle'];await save();let r=await auditCharacterPack({root});assert.equal(r.ok,true);assert.equal(r.targets.find(x=>x.target==='dsh-go-pet-legacy').status,'incompatible');
 manifest.states.idle=['missing'];await save();r=await auditCharacterPack({root});assert.ok(has(r,'mapping-target'));
});
test('rejects unsupported optional container shapes rather than silently skipping them',async t=>{
 const {root,manifest,save}=await fixture(t);manifest.reactions=['idle'];await save();assert.equal((await auditCharacterPack({root})).ok,false);
});
test('refuses an IO canonical path escape before reading content',async t=>{
 const {root}=await fixture(t);let reads=0;const io={...nativeFs,realpath:async p=>p===root?root:'/outside',readFile:async()=>{reads++;throw new Error('must not read');}};
 const r=await auditCharacterPack({root,io});assert.ok(has(r,'path-escape'));assert.equal(reads,0);
});
test('rejects explicit null affine coefficients rather than treating them as defaults',async t=>{
 const {root}=await liveFixture(t);await writeFile(path.join(root,'adapter.json'),JSON.stringify({params:{ParamAngleX:{id:'native',scale:null}}}));
 const r=await auditCharacterPack({root});assert.ok(has(r,'adapter-param'));
});
test('uses injected permission IO for all content reads and propagates abort',async t=>{
 const {root}=await fixture(t);let reads=0;
 const io={...nativeFs,readFile:async(...args)=>{reads++;assert.ok(args[0].startsWith(root+'/'));return nativeFs.readFile(args[0]);}};
 assert.equal((await auditCharacterPack({directory:root,io})).ok,true);assert.equal(reads,2);
 const denied={...io,readFile:async()=>{const e=new Error('secret path should not leak');e.code='EACCES';throw e;}};
 const r=await auditCharacterPack({root,io:denied});assert.ok(has(r,'EACCES'));assert.equal(JSON.stringify(r).includes('secret path'),false);
 const controller=new AbortController();controller.abort();await assert.rejects(auditCharacterPack({root,signal:controller.signal}),{name:'AbortError'});
});
test('rejects manifest path escape before opening outside files',async t=>{
 const {root}=await fixture(t);
 for(const manifest of ['../pack.json','/etc/passwd','C:/pack.json','file:///etc/passwd','a\\pack.json','pack.json'+String.fromCharCode(0)]) {
  const r=await auditCharacterPack({root,manifest}); assert.equal(r.ok,false);assert.ok(has(r,'unsafe-path'),JSON.stringify(r.issues));
 }
});
