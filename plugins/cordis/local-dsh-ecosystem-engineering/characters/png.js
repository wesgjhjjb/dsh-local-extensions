import {inflateSync} from 'node:zlib';
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
function crc32(buffer){let crc=0xffffffff;for(const byte of buffer){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
/** Bounded PNG checks mirrored from the installed dsh-go pet checker. */
export function validatePng(data){
 const errors=[];const bad=code=>{if(!errors.includes(code))errors.push(code);};let width=0,height=0;
 const done=()=>({width,height,errors});
 if(data.length<33||!data.subarray(0,8).equals(signature)){bad('png-header');return done();}
 width=data.readUInt32BE(16);height=data.readUInt32BE(20);
 if(!width||!height||width>4096||height>4096||width*height*4>16777216){bad('png-decoded-size');return done();}
 const depth=data[24],colour=data[25],interlace=data[28],channels={0:1,2:3,3:1,4:2,6:4}[colour];
 if(!({0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]}[colour]??[]).includes(depth)||data[26]!==0||data[27]!==0||interlace>1){bad('png-format');return done();}
 let at=8,palette=0,sawIdat=false,idatEnded=false,sawTrns=false,ended=false;const parts=[];
 while(at<data.length){
  if(at+12>data.length){bad('png-chunk');break;}
  const length=data.readUInt32BE(at),kind=data.toString('ascii',at+4,at+8);
  if(length>data.length-at-12){bad('png-chunk');break;}
  const body=data.subarray(at+8,at+8+length);
  if(!/^[A-Za-z]{4}$/.test(kind))bad('png-chunk-type');
  if(crc32(data.subarray(at+4,at+8+length))!==data.readUInt32BE(at+8+length))bad('png-crc');
  if(at===8&&(kind!=='IHDR'||length!==13))bad('png-header');
  if(kind==='IHDR'&&at!==8)bad('png-duplicate-header');
  if(!(data[at+4]&32)&&!['IHDR','PLTE','IDAT','IEND'].includes(kind))bad('png-critical-chunk');
  if(['acTL','fcTL','fdAT'].includes(kind))bad('png-animated');
  if(['iCCP','zTXt','iTXt','tEXt'].includes(kind))bad('png-metadata');
  if(kind==='PLTE'){if(sawIdat||sawTrns||palette||[0,4].includes(colour)||!length||length>768||length%3)bad('png-palette');palette=length/3;}
  if(kind==='tRNS'){if(sawTrns||sawIdat||!((colour===0&&length===2)||(colour===2&&length===6)||(colour===3&&palette&&length>0&&length<=palette)))bad('png-transparency');sawTrns=true;}
  if(kind==='IDAT'){if(idatEnded||(colour===3&&!palette))bad('png-idat-order');sawIdat=true;parts.push(body);}else if(sawIdat)idatEnded=true;
  at+=length+12;
  if(kind==='IEND'){if(length!==0||at!==data.length)bad('png-trailing');ended=true;break;}
 }
 if(!ended||!sawIdat)bad('png-truncated');
 const bits=channels*depth,rows=[];
 if(interlace===0)rows.push([Math.ceil(width*bits/8),height]);
 else for(const [px,py,dx,dy] of [[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]){const w=Math.max(0,Math.ceil((width-px)/dx)),h=Math.max(0,Math.ceil((height-py)/dy));if(w&&h)rows.push([Math.ceil(w*bits/8),h]);}
 const expected=rows.reduce((s,[stride,count])=>s+(stride+1)*count,0);
 try{const compressed=Buffer.concat(parts);const inflated=inflateSync(compressed,{maxOutputLength:expected+1,info:true});const raw=inflated.buffer;
  if(inflated.engine.bytesWritten!==compressed.length)bad('png-zlib-trailing');
  if(raw.length!==expected)bad('png-member-size');else{let start=0;for(const [stride,count] of rows)for(let y=0;y<count;y++){if(raw[start]>4)bad('png-filter');start+=stride+1;}}
 }catch{bad('png-zlib');}
 return done();
}
