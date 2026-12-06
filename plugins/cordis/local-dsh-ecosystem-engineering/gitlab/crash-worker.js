// Test-only subprocess: real on-disk ownership and HTTP admission across SIGKILL.
import { createServer } from 'node:http';
import { createBridge } from './index.js';
const bridge = await createBridge({
 stateDir:process.argv[2],webhookSecret:'secret',allowedProjectIds:[7],allowedUserIds:[9],
 allowOutbound:!!process.argv[3],gitlabUrl:process.argv[3],apiToken:'token',
 execute:async()=>{process.send({phase:'running'});if(!process.argv[3])await new Promise(()=>{});return {text:'child result'};}
});
const server=createServer(bridge.handleWebhook);await new Promise(r=>server.listen(0,'127.0.0.1',r));
process.send({port:server.address().port});
process.on('message',message=>{if(message==='run')bridge.start();});
