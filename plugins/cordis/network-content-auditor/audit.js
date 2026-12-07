const LAYERS=[["物理层 L1",/物理层|L1/i],["数据链路层 L2",/数据链路层|L2/i],["网络层 L3",/网络层|L3/i],["传输层 L4",/传输层|L4/i],["会话层 L5",/会话层|L5/i],["表示层 L6",/表示层|L6/i],["应用层 L7",/应用层|L7/i]];
const RULES=[
[/端口扫描/,"归类不当","端口扫描是侦察/测绘技术；是否恶意取决于目的与情境，不能直接与破坏性攻击并列。","跨层/侦察"],
[/心脏滴血|Heartbleed/i,"表述错误","Heartbleed 是 OpenSSL TLS/DTLS 心跳扩展实现的越界读取漏洞（CVE-2014-0160），可泄露进程内存；不是破解加密算法。","TLS实现漏洞"],
[/SSL剥离|SSL stripping/i,"归类有争议","属于中间人场景下将 HTTPS 降级为 HTTP 的协议/部署攻击；并非破解密码学。","跨层/协议降级"],
[/DNS欺骗/,"归类有争议","DNS 是应用层协议，但欺骗常涉及缓存投毒、解析器或网络路径；不宜仅归入 OSI L7。","应用协议及网络路径"],
[/Ping of Death/i,"过时背景缺失","主要是历史性畸形/超大 IP 分片处理问题；现代系统通常已修复。应标明历史背景。","网络层（历史）"],
[/零日攻击/,"分类维度混杂","零日描述漏洞在厂商未知或尚无补丁时被利用的状态/时机，不是 OSI 层或独立攻击技术。","漏洞生命周期"],
[/APT攻击/,"分类维度混杂","APT描述长期、有资源且有目标性的威胁活动/行动者，不是协议层攻击类型。","威胁活动/行动者"],
[/供应链攻击/,"分类维度混杂","描述通过供应链关系进入目标的路径，可能涉及构建系统、依赖、更新通道等多个层面。","入侵路径"],
[/勒索软件/,"分类维度混杂","勒索软件是恶意软件/影响类别，可经多种初始访问方式传播；不对应单一 OSI 层。","恶意软件/影响"],
[/网络钓鱼|鲸钓攻击|鱼叉式钓鱼/,"分类维度混杂","钓鱼类型属于社会工程及投递方式，不属于 OSI 协议层分类。","社会工程/投递"],
[/AI提示注入/,"分类维度混杂","提示注入针对 LLM 应用的指令/数据边界，属于 AI 应用安全，不是 OSI 网络层攻击。","AI应用安全"],
[/深度伪造/,"分类维度混杂","深度伪造是合成媒体技术，可被用于欺诈或信息操纵，不是网络协议攻击。","合成媒体/滥用"],
[/DDoS|ICMP Flood|UDP Flood|SYN Flood|CC攻击/i,"分类过度简化","拒绝服务可发生在网络、传输或应用层；DDoS强调分布式来源，不是单独的 OSI 层。","跨层/可用性攻击"],
[/IP欺骗/,"表述不完整","源地址伪造不能单靠伪造源 IP 完成双向会话劫持；可达性和协议状态很重要。","网络层"],
[/MAC洪泛/,"效果夸大","可能导致交换机未知单播泛洪，但不保证攻击者能窃听所有流量；实现和防护配置影响结果。","数据链路层"],
[/无线干扰/,"归类近似","射频干扰可降低可用性；不等于协议漏洞利用，效果受频段与环境影响。","物理层/射频"],
[/DHCP饿死/,"表述不完整","属于 DHCP 地址池资源耗尽；影响依赖接入条件及服务器/交换机防护。","链路接入/应用协议"],
[/VLAN跳跃/,"表述不完整","常见成因包括交换机错误配置和特定封装协商；不能概括为 VLAN 协议本身有通用漏洞。","数据链路层/配置"],
[/ARP欺骗/,"基本准确","利用局域网内 ARP 缺少认证这一特点伪造地址映射；影响范围受二层广播域和防护措施限制。","数据链路层"]];
const SOURCES=[{title:"RFC 1122: Internet host communication layers",url:"https://www.rfc-editor.org/rfc/rfc1122"},{title:"RFC 9293: Transmission Control Protocol",url:"https://www.rfc-editor.org/rfc/rfc9293"},{title:"RFC 8200: IPv6 Specification",url:"https://www.rfc-editor.org/rfc/rfc8200"},{title:"NVD CVE-2014-0160 Heartbleed",url:"https://nvd.nist.gov/vuln/detail/CVE-2014-0160"},{title:"CISA: Understanding Denial-of-Service Attacks",url:"https://www.cisa.gov/news-events/news/understanding-denial-service-attacks"},{title:"OWASP Web Security Testing Guide",url:"https://owasp.org/www-project-web-security-testing-guide/"},{title:"NIST SP 800-61 Rev. 2 Incident Handling Guide",url:"https://csrc.nist.gov/pubs/sp/800/61/r2/final"}];
function collect(text){let layer="未标注",items=[];for(const line of text.split(/\r?\n/)){const h=LAYERS.find(x=>x[1].test(line));if(h)layer=h[0];const m=line.match(/^\s*[-*•]\s*([^：:]+?)\s*[：:]/);if(m)items.push({layer,title:m[1].trim(),text:line.trim()})}return items}
export function audit(text,{mode="traceable",audience="learner"}={}){if(typeof text!=="string"||!text.trim())throw Error("请提供待核验的文案、字幕或转录文本。");const items=collect(text),findings=[];for(const [re,status,note,layer] of RULES)if(re.test(text))findings.push({status,layer,note});const n=text.match(/(?:OSI\s*)?七层模型.{0,40}?(\d+)种/iu);if(n&&items.length&&Number(n[1])!==items.length)findings.unshift({status:"数量不符",layer:"结构核验",note:"文案声称 "+n[1]+" 种；按项目符号解析计数为 "+items.length+" 项。"});if(items.length&&!n)findings.unshift({status:"数量声明缺失",layer:"结构核验",note:"本次解析到 "+items.length+" 项，但文本未找到可机器识别的“X种”数量声明。"});for(const item of items.filter(x=>/端口扫描|APT攻击|零日攻击|供应链攻击|网络钓鱼|鲸钓攻击|鱼叉式钓鱼|勒索软件|AI提示注入|深度伪造/.test(x.title))){const rule=RULES.find(r=>r[0].test(item.title));findings.push({status:"OSI归类不恰当",claim:item.title,layer:item.layer,note:item.title+"属于"+(rule?rule[3]:"跨层/非OSI网络协议分类")+"，不宜用单一 OSI 层概括。"})}const verdict=findings.some(x=>/表述错误|数量不符/.test(x.status))?"存在明确错误":findings.length?"需修订与补充":"未发现规则命中的明显问题";const summaries={viewer:"先看结论和数量差异；视频把不同维度的威胁并列为 OSI 七层分类，容易造成误解。",learner:"将协议层、攻击目标、入侵路径、威胁活动和恶意软件分开；OSI 不是所有网络安全事件的分类法。",creator:"建议改成“按 OSI 通信层举例，并补充跨层与非协议类威胁”，避免声称所有条目都能严格归入单一层。"};return{verdict,inputStatus:"仅分析收到的文本；未据此宣称读取或转录视频音轨。",mode:mode==="quick"?"quick":"traceable",modeNote:mode==="quick"?"规则与内置知识快速核验，未执行实时联网检索。":"附可复查资料入口；本次未执行实时联网检索，链接内容尚未逐页验证。",audience:audience in summaries?audience:"learner",audienceSummary:summaries[audience]||summaries.learner,itemCount:items.length,items,findings,overall:"建议修正数量、Heartbleed 描述、端口扫描性质，以及跨层/非OSI项目的分类表达。",sources:mode==="quick"?[]:SOURCES}}
