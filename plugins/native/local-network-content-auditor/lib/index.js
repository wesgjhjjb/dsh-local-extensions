import { audit } from './audit.js'
export { audit }
export const name = 'local-network-content-auditor'
const states = new Map()
const stateFor = (scope) => { const key = scope?.sessionId || 'default'; if (!states.has(key)) states.set(key, { input: '', report: null, status: '粘贴文本后开始审计。' }); return states.get(key) }
const reportText = (s) => { if (!s.report) return '尚未运行审计。'; const r=s.report; const fs=r.findings.map(x=>`- ${x.status}${x.claim?`：${x.claim}`:''}：${x.note}`); return ['网络内容审计报告',`结论：${r.verdict}`,`解析条目：${r.itemCount}`,'',r.audienceSummary,'','发现：',...(fs.length?fs:['- 未发现规则命中']),'',r.overall].join('\n').slice(0,8000) }
function view(caps) { const placement=caps?.surfaces?.includes('session.tab')?'session.tab':'features'; return {v:2,type:'stack',title:'网络内容审计',children:[
 {type:'text',text:'仅分析你粘贴的文本。URL 不会被抓取或转录。',tone:'muted'},
 {type:'textField',label:'URL 或文案/字幕',bind:'data.input',placeholder:'粘贴转录文本；URL 仅作为来源说明',multiline:true,maxLines:8},
 {type:'actions',items:[{label:'开始审计',action:'run',icon:'search',style:'primary'}]},
 {type:'text',text:{$:'data.status'},tone:'muted'}, {type:'metric',label:'解析条目',value:{$:'data.itemCount'}}, {type:'callout',text:{$:'data.verdict'},tone:'info'}, {type:'list',items:{$:'data.findings'}},
 {type:'actions',items:[{label:'复制报告',action:'copy',icon:'copy',style:'plain'}]}, {type:'text',text:`面板位置：${placement}`,tone:'muted'}] } }
const dataOf = (s) => { const r=s.report; return {input:s.input,status:s.status,itemCount:String(r?.itemCount??0),verdict:r?.verdict||'尚未运行审计。',findings:(r?.findings||[]).slice(0,50).map(x=>({title:x.status,subtitle:x.note,icon:/错误|不符/.test(x.status)?'warning':'info',tone:/错误|不符/.test(x.status)?'bad':'warn'}))} }
export function apply(ctx) { ctx.inject(['dshGo'], (ctx) => { ctx.dshGo.panel('audit',{view:(_s,c)=>view(c),data:(scope,emit)=>{const s=stateFor(scope);emit(dataOf(s));return()=>{}},actions:{run:(scope,event)=>{const s=stateFor(scope);const input=String(event?.value?.input||'').trim();if(!input)return{toast:'请先粘贴文案或字幕'};s.input=input;if(/^https?:\/\//i.test(input)){s.report=null;s.status='检测到 URL；请先转录，再粘贴文本。';return{patch:dataOf(s),toast:'URL 未抓取，请提供转录文本'}}s.report=audit(input);s.status='本地文本审计完成。';return{patch:dataOf(s),toast:'审计完成'}},copy:(scope)=>({copy:reportText(stateFor(scope)),toast:'报告已复制'})}}) }) }
