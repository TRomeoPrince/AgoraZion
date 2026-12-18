import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, normalizeState } from '../src/store.js';
import { asEvent, asRepository, GitHubClient } from '../src/github.js';
import { buildHandover } from '../src/handover.js';
import { createApp } from '../src/server.js';
import { EndpointStore, normalizeEndpointEvent, summarizeNetworkEvents } from '../src/endpoint.js';
import { normalizeFibratusEvent } from '../src/fibratus.js';
import { evaluateSystemAudit } from '../src/detection.js';
import { IntelStore, normalizeIndicator } from '../src/intel.js';

const sampleRepo = {
  id: 1, name: 'SENTINEL.', full_name: 'TRomeoPrince/SENTINEL.',
  owner: { login: 'TRomeoPrince' }, html_url: 'https://github.com/TRomeoPrince/SENTINEL.',
  description: 'Your project memory', language: 'JavaScript', pushed_at: '2026-12-01T10:00:00Z',
  default_branch: 'main', stargazers_count: 3, forks_count: 1, open_issues_count: 2,
  topics: ['dashboard'], archived: false, private: false,
};

async function withServer(fn,{accessKey='', github, sensorToken='', endpointFile}={}) {
  const dir=await mkdtemp(join(tmpdir(),'sentinel-test-'));
  const app=await createApp({ username:'TRomeoPrince', dataFile:join(dir,'workspace.json'), port:0, host:'127.0.0.1', accessKey, sensorToken, endpointFile:endpointFile||join(dir,'endpoint-events.jsonl'),
    github:github||{repositories:async()=>[asRepository(sampleRepo)],events:async()=>[],detail:async()=>({repository:asRepository(sampleRepo),commits:[],workflows:[],readme:'',languages:{JavaScript:300},fetchedAt:'2026-12-01T00:00:00Z'})} });
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  try { await fn(base,app); }
  finally { await new Promise(resolve=>app.server.close(resolve)); await rm(dir,{recursive:true,force:true}); }
}
const jsonFetch=(base,path,method='GET',body)=>fetch(base+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});

test('GitHub repository mapping retains real metadata',()=>{
  const r=asRepository(sampleRepo);
  assert.equal(r.fullName,'TRomeoPrince/SENTINEL.');
  assert.equal(r.stars,3);assert.equal(r.archived,false);assert.equal(r.language,'JavaScript');
});
test('GitHub events filter unsupported event types',()=>{
  assert.equal(asEvent({type:'GollumEvent',repo:{name:'x/y'}}),null);
  assert.equal(asEvent({type:'PushEvent',id:'1',repo:{name:'x/y'},created_at:'2026-12-01T00:00:00Z'}).detail,'');
});
test('GitHub client handles rate limits without leaking secrets',async()=>{
  const client=new GitHubClient('MY_TEST_TOKEN',async()=>({ok:false,status:403}));
  await assert.rejects(client.repositories('TRomeoPrince'),/rate limit/);
});
test('Store serializes concurrent writes and survives reload',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-store-'));
  const file=join(dir,'workspace.json');
  try{
    const store=new Store(file,'TRomeoPrince');await store.load();
    await Promise.all(Array.from({length:18},(_,i)=>store.update(s=>{s.ideas.push({id:String(i).padStart(32,'a'),title:`Idea ${i}`,body:'',status:'spark',priority:'low',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});})));
    assert.equal(store.state.ideas.length,18);
    const loaded=new Store(file,'TRomeoPrince');await loaded.load();
    assert.equal(loaded.state.ideas.length,18);
    assert.deepEqual(JSON.parse(await readFile(file,'utf8')).ideas.length,18);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('Backup normalization drops cache and rejects unexpected data',()=>{
  const backup=normalizeState({settings:{username:'TRomeoPrince'},ideas:[{id:'a'.repeat(32),title:'A',status:'building'}],notes:{'a/b':'Good','../../secret':'No'},starred:['a/b'],cache:{repositories:[{secret:'x'}]}});
  assert.equal(backup.ideas[0].id,'a'.repeat(32));
  assert.equal(backup.cache.repositories.length,0);
  assert.equal(backup.notes['../../secret'],undefined);
});
test('Handover distinguishes verified data from manual notes',()=>{
  const markdown=buildHandover({repository:asRepository(sampleRepo),commits:[],workflows:[],readme:'# Real README',languages:{JavaScript:2},fetchedAt:'2026-12-01T00:00:00Z'},'Deploy after testing.');
  assert.match(markdown,/SENTINEL\./);assert.match(markdown,/verified/i);assert.match(markdown,/Deploy after testing/);assert.match(markdown,/No commit data was available/);assert.match(markdown,/Real README/);
});
test('HTTP frontend, headers, sync, ideas, notes, handover and backup work',async()=>{
  await withServer(async(base)=>{
    const home=await fetch(base+'/');assert.equal(home.status,200);assert.match(await home.text(),/Everything you build/);
    assert.equal(home.headers.get('x-frame-options'),'DENY');
    assert.equal((await jsonFetch(base,'/api/bootstrap').then(r=>r.json())).repositories.length,0);
    const sync=await jsonFetch(base,'/api/sync','POST',{});assert.equal(sync.status,200);assert.equal((await sync.json()).repositories[0].name,'SENTINEL.');
    const idea=await jsonFetch(base,'/api/ideas','POST',{title:'New invention',body:'Useful',priority:'high'});assert.equal(idea.status,201);
    const id=(await idea.json()).idea.id;
    assert.equal((await jsonFetch(base,`/api/ideas/${id}`,'PATCH',{status:'building'}).then(r=>r.json())).idea.status,'building');
    assert.equal((await jsonFetch(base,'/api/notes/TRomeoPrince/SENTINEL.','PUT',{note:'Preserve decisions'})).status,200);
    assert.match(await fetch(base+'/api/handover/TRomeoPrince/SENTINEL.').then(r=>r.text()),/Preserve decisions/);
    const backup=await fetch(base+'/api/export').then(r=>r.json());assert.equal(backup.ideas.length,1);assert.equal(backup.notes['TRomeoPrince/SENTINEL.'],'Preserve decisions');
    assert.equal((await jsonFetch(base,'/api/ideas/'+id,'DELETE',{})).status,200);
    assert.equal((await jsonFetch(base,'/api/import','POST',backup)).status,200);
    assert.equal((await jsonFetch(base,'/api/bootstrap').then(r=>r.json())).ideas.length,1);
    assert.equal((await fetch(base+'/api/../../etc/passwd')).status,404);
  });
});
test('Protected mode rejects unauthenticated API requests and disallows weak public binding',async()=>{
  await assert.rejects(createApp({host:'0.0.0.0',port:0,accessKey:''}),/requires SENTINEL_ACCESS_KEY/);
  await withServer(async(base)=>{
    const bootstrap=await jsonFetch(base,'/api/bootstrap');assert.equal(bootstrap.status,401);
    const bad=await jsonFetch(base,'/api/auth/login','POST',{key:'no'});assert.equal(bad.status,401);
    const login=await jsonFetch(base,'/api/auth/login','POST',{key:'this-is-a-really-long-password'});assert.equal(login.status,200);
    const session=login.headers.get('set-cookie').split(';')[0];
    const ok=await fetch(base+'/api/bootstrap',{headers:{Cookie:session}});assert.equal(ok.status,200);
    const cross=await fetch(base+'/api/sync',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://attacker.invalid',Cookie:session},body:'{}'});assert.equal(cross.status,403);
  },{accessKey:'this-is-a-really-long-password'});
});


test('SENTINEL standalone interface meets Phase 7 accessibility and responsive contracts',async()=>{
  const [html,css,app]=await Promise.all([
    readFile(new URL('../public/index.html',import.meta.url),'utf8'),
    readFile(new URL('../public/styles.css',import.meta.url),'utf8'),
    readFile(new URL('../public/app.js',import.meta.url),'utf8')
  ]);
  assert.match(html,/<main\b/i,'SENTINEL must expose a main landmark');
  assert.match(html,/<dialog[^>]*aria-labelledby=["']modal-title["']/i,'SENTINEL editor dialog must have an accessible name');
  assert.match(html,/aria-live=["']polite["']/i,'SENTINEL must announce non-blocking feedback');
  assert.match(html,/role=["']alert["']/i,'SENTINEL must expose authentication errors to assistive technology');
  assert.match(css,/:focus-visible/,'SENTINEL must provide visible keyboard focus');
  assert.match(css,/prefers-reduced-motion\s*:\s*reduce/,'SENTINEL must respect reduced-motion preferences');
  assert.match(css,/@media\s*\([^)]*max-width/i,'SENTINEL must provide narrow-screen layouts');
  assert.match(app,/heading\.id=['"]modal-title['"]/,'dynamic dialogs must label themselves from their visible heading');
});


test('Endpoint event normalization rejects incomplete network and DNS records',()=>{
  assert.equal(normalizeEndpointEvent({type:'network_connection',remoteAddress:'1.2.3.4'}),null);
  assert.equal(normalizeEndpointEvent({type:'dns_query'}),null);
  const event=normalizeEndpointEvent({type:'network_connection',protocol:'tcp',remoteAddress:'1.2.3.4',remotePort:443,pid:42,processName:'browser.exe'});
  assert.equal(event.protocol,'TCP');assert.equal(event.remotePort,443);assert.equal(event.pid,42);
  assert.equal(event.commandLine,undefined);
});

test('Endpoint store keeps bounded, newest-first local telemetry',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-endpoint-'));
  try{
    const store=new EndpointStore(join(dir,'events.jsonl'),2);
    await store.append({type:'process_start',pid:1,processName:'one.exe'});
    await store.append({type:'process_start',pid:2,processName:'two.exe'});
    await store.append({type:'process_start',pid:3,processName:'three.exe'});
    const rows=await store.list(10);
    assert.equal(rows.length,2);assert.equal(rows[0].processName,'three.exe');assert.equal(rows[1].processName,'two.exe');
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('Endpoint ingestion requires local sensor token and exposes read-only events',async()=>{
  const token='sentinel-test-token-'.padEnd(48,'x');
  await withServer(async(base)=>{
    const denied=await jsonFetch(base,'/api/endpoint/ingest','POST',{events:[{type:'sensor_heartbeat'}]});
    assert.equal(denied.status,401);
    const accepted=await fetch(base+'/api/endpoint/ingest',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({events:[
      {type:'process_start',pid:777,processName:'example.exe'},
      {type:'network_connection',pid:777,processName:'example.exe',protocol:'TCP',remoteAddress:'203.0.113.10',remotePort:443}
    ]})});
    assert.equal(accepted.status,202);assert.equal((await accepted.json()).accepted,2);
    const listed=await jsonFetch(base,'/api/endpoint/events?limit=20').then(r=>r.json());
    assert.equal(listed.events.length,2);assert.equal(listed.events[0].type,'network_connection');
    const status=await jsonFetch(base,'/api/endpoint/status').then(r=>r.json());
    assert.equal(status.connected,true);assert.equal(status.eventCount,2);
    const network=await jsonFetch(base,'/api/endpoint/network').then(r=>r.json());
    assert.equal(network.connections.length,1);assert.equal(network.connections[0].processName,'example.exe');
  },{sensorToken:token});
});


test('Fibratus ETW events normalize process, network and DNS telemetry',()=>{
  const process=normalizeFibratusEvent({name:'CreateProcess',timestamp:'2026-12-18T00:00:00Z',pid:88,process:{name:'chrome.exe',exe:'C:\\\\Program Files\\\\Chrome\\\\chrome.exe'},params:{ppid:12}});
  assert.equal(process.type,'process_start');assert.equal(process.pid,88);assert.equal(process.processName,'chrome.exe');
  const network=normalizeFibratusEvent({name:'Connect',pid:88,process:{name:'chrome.exe'},params:{dip:'203.0.113.8',dport:443,sip:'192.0.2.10',sport:52000,l4_proto:'tcp'}});
  assert.equal(network.type,'network_connection');assert.equal(network.remoteAddress,'203.0.113.8');assert.equal(network.direction,'outbound');assert.equal(network.protocol,'TCP');
  const dns=normalizeFibratusEvent({name:'ReplyDns',pid:88,params:{name:'Example.COM',answers:['203.0.113.5'],rcode:'NOERROR'}});
  assert.equal(dns.type,'dns_query');assert.equal(dns.query,'Example.COM');assert.deepEqual(dns.answers,['203.0.113.5']);assert.equal(dns.resultCode,'NOERROR');
  const file=normalizeFibratusEvent({name:'WriteFile',pid:88,params:{file_path:'C:\\\\Users\\\\Public\\\\sample.tmp',io_size:64}});
  assert.equal(file.type,'file_event');assert.equal(file.target,'C:\\\\Users\\\\Public\\\\sample.tmp');
  const registry=normalizeFibratusEvent({name:'RegSetValue',pid:88,params:{reg_path:'HKCU\\\\Software\\\\Run'}});
  assert.equal(registry.type,'registry_event');
  assert.equal(normalizeFibratusEvent({name:'UnknownEvent',pid:88}),null);
});

test('Fibratus intake accepts authenticated raw ETW events and rejects unknown events',async()=>{
  const token='fibratus-test-token-'.padEnd(48,'x');
  await withServer(async(base)=>{
    const denied=await fetch(base+'/api/endpoint/fibratus',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Connect',params:{dip:'203.0.113.9',dport:443,l4_proto:'tcp'}})});
    assert.equal(denied.status,401);
    const response=await fetch(base+'/api/endpoint/fibratus',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({name:'Connect',pid:321,process:{name:'browser.exe'},params:{dip:'203.0.113.9',dport:443,sip:'192.0.2.2',sport:50100,l4_proto:'tcp'}})});
    assert.equal(response.status,202);assert.equal((await response.json()).accepted,1);
    const unsupported=await fetch(base+'/api/endpoint/fibratus',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({name:'UnknownEvent'})});
    assert.equal(unsupported.status,422);
    const data=await jsonFetch(base,'/api/endpoint/events?limit=20').then(r=>r.json());
    assert.equal(data.events.length,1);assert.equal(data.events[0].source,'fibratus-etw');
  },{sensorToken:token});
});


test('Endpoint store attributes a domain only from a recent observed DNS answer',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-domain-'));
  try{
    const store=new EndpointStore(join(dir,'events.jsonl'),20);
    await store.appendBatch([
      {type:'dns_query',source:'fibratus-etw',observedAt:'2026-12-18T10:00:00Z',query:'example.com',answers:['203.0.113.20']},
      {type:'network_connection',source:'fibratus-etw',observedAt:'2026-12-18T10:01:00Z',protocol:'TCP',remoteAddress:'203.0.113.20',remotePort:443},
      {type:'dns_query',source:'fibratus-etw',observedAt:'2026-12-18T10:02:00Z',query:'alpha.example',answers:['203.0.113.21']},
      {type:'dns_query',source:'fibratus-etw',observedAt:'2026-12-18T10:02:10Z',query:'beta.example',answers:['203.0.113.21']},
      {type:'network_connection',source:'fibratus-etw',observedAt:'2026-12-18T10:03:00Z',protocol:'TCP',remoteAddress:'203.0.113.21',remotePort:443},
      {type:'dns_query',source:'fibratus-etw',observedAt:'2026-12-18T09:00:00Z',query:'old.example',answers:['203.0.113.22']},
      {type:'network_connection',source:'fibratus-etw',observedAt:'2026-12-18T10:00:00Z',protocol:'TCP',remoteAddress:'203.0.113.22',remotePort:443}
    ]);
    const rows=await store.list(20);
    const exact=rows.find(e=>e.remoteAddress==='203.0.113.20');
    const ambiguous=rows.find(e=>e.remoteAddress==='203.0.113.21');
    const stale=rows.find(e=>e.remoteAddress==='203.0.113.22');
    assert.equal(exact.domain,'example.com');assert.equal(exact.domainConfidence,'dns-answer-match');
    assert.equal(ambiguous.domain,'');assert.equal(ambiguous.domainConfidence,'ambiguous-shared-ip');assert.match(ambiguous.domainCandidates,/alpha\.example.*beta\.example/);
    assert.equal(stale.domain,'');assert.equal(stale.domainConfidence,'');
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('Fibratus maps network send and receive byte counters',()=>{
  const sent=normalizeFibratusEvent({name:'Send',pid:1,params:{dip:'203.0.113.1',dport:443,sip:'192.0.2.1',sport:50000,l4_proto:'tcp',size:1200}});
  const received=normalizeFibratusEvent({name:'Recv',pid:1,params:{dip:'203.0.113.1',dport:443,sip:'192.0.2.1',sport:50000,l4_proto:'tcp',size:3400}});
  assert.equal(sent.bytesSent,1200);assert.equal(sent.direction,'outbound');
  assert.equal(received.bytesReceived,3400);assert.equal(received.direction,'inbound');
});


test('System audit rules distinguish high-risk settings from review-only inventory',()=>{
  const findings=evaluateSystemAudit({
    observedAt:'2026-12-18T10:00:00Z',
    defender:{available:true,antivirusEnabled:false,realTimeProtectionEnabled:false,runningMode:'Normal'},
    firewallProfiles:[{name:'Public',enabled:false}],
    startupEntries:[
      {kind:'run-key',name:'Suspicious updater',command:'C:\\\\Users\\\\Alice\\\\AppData\\\\Local\\\\Temp\\\\update.exe',signatureStatus:'NotSigned'},
      {kind:'run-key',name:'Trusted app',command:'C:\\\\Program Files\\\\Example\\\\app.exe',signatureStatus:'Valid'},
      {kind:'run-key',name:'Tampered app',command:'C:\\\\Program Files\\\\Example\\\\bad.exe',signatureStatus:'HashMismatch'}
    ]
  });
  assert.equal(findings.filter(e=>e.severity==='high').length,4);
  assert.equal(findings.some(e=>e.severity==='medium'&&e.finding.includes('user-writable')),true);
  assert.equal(findings.some(e=>e.finding.includes('Trusted app')),false);
});

test('Defender passive mode is not misreported as disabled antivirus',()=>{
  const findings=evaluateSystemAudit({defender:{available:true,antivirusEnabled:false,realTimeProtectionEnabled:false,runningMode:'Passive'}});
  assert.equal(findings.some(e=>e.severity==='high'),false);
  assert.equal(findings[0].severity,'info');
});

test('System audit intake is local-token protected and stores explainable findings',async()=>{
  const token='sentinel-audit-token-'.padEnd(48,'x');
  await withServer(async(base)=>{
    const denied=await fetch(base+'/api/endpoint/audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({defender:{available:true,realTimeProtectionEnabled:false}})});
    assert.equal(denied.status,401);
    const response=await fetch(base+'/api/endpoint/audit',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({snapshot:{defender:{available:true,antivirusEnabled:true,realTimeProtectionEnabled:false,runningMode:'Normal'},firewallProfiles:[]}})});
    assert.equal(response.status,202);assert.ok((await response.json()).accepted>=1);
    const data=await jsonFetch(base,'/api/endpoint/events?limit=20').then(r=>r.json());
    assert.equal(data.events[0].type,'system_audit');assert.equal(data.events[0].severity,'high');assert.match(data.events[0].finding,/Real-time protection/);
  },{sensorToken:token});
});


test('YARA-X scan matches retain rule provenance and default to review severity',()=>{
  const matches=evaluateSystemAudit({yaraFindings:[
    {path:'C:\\\\Temp\\\\sample.exe',rules:[{identifier:'Suspicious.Loader',namespace:'community',metadata:{severity:'high',author:'Example'}}]},
    {path:'C:\\\\Temp\\\\other.bin',rules:[{identifier:'Unknown.Rule',metadata:{}}]}
  ]});
  assert.equal(matches.length,2);
  assert.equal(matches[0].severity,'high');assert.match(matches[0].evidence,/Suspicious.Loader/);assert.match(matches[0].evidence,/community/);
  assert.equal(matches[1].severity,'medium');
});

test('YARA-X no-match scan is reported without claiming the target is clean',()=>{
  const result=evaluateSystemAudit({yaraScanCompleted:true,yaraTarget:'C:\\\\Samples'});
  assert.equal(result[0].severity,'info');assert.match(result[0].recommendation,/not proof/i);
});


test('Threat intelligence normalization validates domains, IPs and SHA-256 hashes',()=>{
  assert.equal(normalizeIndicator({type:'domain',value:'Sub.Example.com.'}).value,'sub.example.com');
  assert.equal(normalizeIndicator({type:'ip',value:'203.0.113.7'}).type,'ip');
  assert.equal(normalizeIndicator({type:'ip',value:'999.999.999.999'}),null);
  assert.equal(normalizeIndicator({type:'sha256',value:'a'.repeat(64)}).value,'a'.repeat(64));
  assert.equal(normalizeIndicator({type:'sha256',value:'not-a-hash'}),null);
});

test('Local threat intelligence imports, expires and matches domain subdomains and IPs',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-intel-'));
  try{
    const intel=new IntelStore(join(dir,'intel.json'));
    const result=await intel.importBatch([
      {type:'domain',value:'malware.example',source:'test-feed',threatType:'c2',confidence:'high'},
      {type:'ip',value:'203.0.113.44',source:'test-feed',threatType:'botnet'},
      {type:'sha256',value:'b'.repeat(64),source:'hash-feed',threatType:'malware'},
      {type:'domain',value:'expired.example',source:'old-feed',expiresAt:'2020-01-01T00:00:00Z'}
    ]);
    assert.equal(result.added,4);assert.equal(result.ignored,0);
    const domainMatches=await intel.matchEvent({domain:'cdn.malware.example'});
    assert.equal(domainMatches.length,1);assert.equal(domainMatches[0].threatType,'c2');
    const ipMatches=await intel.matchEvent({remoteAddress:'203.0.113.44'});
    assert.equal(ipMatches.length,1);
    assert.equal((await intel.matchEvent({domain:'expired.example'})).length,0);
    assert.equal((await intel.matchEvent({sha256:'b'.repeat(64)})).length,1);
    assert.equal((await intel.status()).active,3);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('Threat intelligence import API requires local sensor authentication',async()=>{
  const token='sentinel-intel-token-'.padEnd(48,'x');
  await withServer(async(base)=>{
    const denied=await fetch(base+'/api/intel/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({indicators:[{type:'domain',value:'bad.example'}]})});
    assert.equal(denied.status,401);
    const accepted=await fetch(base+'/api/intel/import',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({indicators:[{type:'domain',value:'bad.example',source:'unit-test'}]})});
    assert.equal(accepted.status,202);assert.equal((await accepted.json()).added,1);
    const status=await jsonFetch(base,'/api/intel/status').then(r=>r.json());
    assert.equal(status.active,1);
    const event=await fetch(base+'/api/endpoint/ingest',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({events:[{type:'dns_query',query:'bad.example',source:'test-sensor'}]})});
    assert.equal(event.status,202);
    const listed=await jsonFetch(base,'/api/endpoint/events?limit=20').then(r=>r.json());
    assert.equal(listed.events[0].threatIntel[0].value,'bad.example');
  },{sensorToken:token});
});


test('Network activity summaries group by process and destination and aggregate observed traffic',()=>{
  const groups=summarizeNetworkEvents([
    {type:'network_connection',pid:12,processName:'browser.exe',processPath:'C:\\\\Browser\\\\browser.exe',protocol:'TCP',remoteAddress:'203.0.113.30',remotePort:443,direction:'outbound',operation:'connect',observedAt:'2026-12-18T10:00:00Z',domain:'cdn.example.com',bytesSent:0,bytesReceived:0,threatIntel:[{id:'ioc-1',source:'test-feed'}]},
    {type:'network_connection',pid:12,processName:'browser.exe',protocol:'TCP',remoteAddress:'203.0.113.30',remotePort:443,direction:'outbound',operation:'send',observedAt:'2026-12-18T10:00:02Z',bytesSent:512,bytesReceived:0,threatIntel:[{id:'ioc-1',source:'test-feed'}]},
    {type:'network_connection',pid:99,processName:'other.exe',protocol:'TCP',remoteAddress:'203.0.113.30',remotePort:443,direction:'outbound',operation:'connect',observedAt:'2026-12-18T10:00:03Z'}
  ]);
  assert.equal(groups.length,2);
  const browser=groups.find(item=>item.pid===12);
  assert.equal(browser.domain,'cdn.example.com');assert.equal(browser.connectionCount,1);assert.equal(browser.dataEventCount,1);
  assert.equal(browser.bytesSent,512);assert.equal(browser.threatIntel.length,1);
});

test('Windows Event Log records become explainable findings without raw script content',()=>{
 const findings=evaluateSystemAudit({eventLogFindings:[
  {logName:'Microsoft-Windows-Windows Defender/Operational',eventId:1116,provider:'Microsoft-Windows-Windows Defender',recordId:42,observedAt:'2026-12-18T05:00:00Z'},
  {logName:'Security',eventId:4625,user:'alice',ipAddress:'203.0.113.4'},
  {logName:'System',eventId:7045,serviceName:'UnknownUpdater'},
  {logName:'Microsoft-Windows-PowerShell/Operational',eventId:4104,provider:'PowerShell'}
 ]});
 assert.equal(findings.length,4);assert.equal(findings[0].severity,'high');assert.match(findings[0].finding,/Defender reported a threat/);
 assert.equal(findings[1].severity,'medium');assert.match(findings[1].recommendation,/does not establish a brute-force/i);
 assert.match(findings[2].finding,/service was installed/i);assert.match(findings[3].finding,/script content omitted/i);
 assert.doesNotMatch(JSON.stringify(findings),/ScriptBlockText|secret-command-content/i);
});

test('Windows Event Log collector intake is protected and returns audit findings',async()=>{
 const token='sentinel-eventlog-token-'.padEnd(48,'x');
 await withServer(async(base)=>{
  const denied=await fetch(base+'/api/endpoint/audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snapshot:{eventLogFindings:[{logName:'Security',eventId:4625}]}})});
  assert.equal(denied.status,401);
  const accepted=await fetch(base+'/api/endpoint/audit',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({snapshot:{eventLogFindings:[{logName:'System',eventId:7045,serviceName:'ExampleSvc',observedAt:'2026-12-18T05:00:00Z'}]}})});
  assert.equal(accepted.status,202);
  const data=await jsonFetch(base,'/api/endpoint/events?limit=20').then(r=>r.json());
  assert.equal(data.events[0].type,'system_audit');assert.match(data.events[0].finding,/service was installed/i);
 },{sensorToken:token});
});


test('Endpoint store attributes network events to observed process instances and parent ancestry',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sentinel-process-tree-'));
 try{
  const store=new EndpointStore(join(dir,'events.jsonl'),30);
  await store.appendBatch([
   {type:'process_start',pid:10,processName:'explorer.exe',processPath:'C:\\\\Windows\\\\explorer.exe',observedAt:'2026-12-18T10:00:00Z'},
   {type:'process_start',pid:11,processName:'services.exe',processPath:'C:\\\\Windows\\\\services.exe',observedAt:'2026-12-18T10:00:10Z'},
   {type:'process_start',pid:20,processName:'browser.exe',processPath:'C:\\\\Browser\\\\browser.exe',parentPid:10,observedAt:'2026-12-18T10:01:00Z'},
   {type:'network_connection',pid:20,protocol:'TCP',remoteAddress:'203.0.113.40',remotePort:443,observedAt:'2026-12-18T10:02:00Z'},
   {type:'process_start',pid:20,processName:'replacement.exe',processPath:'C:\\\\Temp\\\\replacement.exe',parentPid:11,observedAt:'2026-12-18T10:02:30Z'},
   {type:'network_connection',pid:20,protocol:'TCP',remoteAddress:'203.0.113.43',remotePort:443,observedAt:'2026-12-18T10:02:45Z'},
   {type:'process_stop',pid:20,observedAt:'2026-12-18T10:03:00Z'},
   {type:'network_connection',pid:20,protocol:'TCP',remoteAddress:'203.0.113.41',remotePort:443,observedAt:'2026-12-18T10:04:00Z'},
   {type:'process_start',pid:20,processName:'replacement-again.exe',processPath:'C:\\\\Temp\\\\replacement-again.exe',parentPid:10,observedAt:'2026-12-18T10:05:00Z'},
   {type:'network_connection',pid:20,protocol:'TCP',remoteAddress:'203.0.113.42',remotePort:443,observedAt:'2026-12-18T10:06:00Z'}
  ]);
  const rows=await store.list(30);
  const first=rows.find(e=>e.remoteAddress==='203.0.113.40');
  const reused=rows.find(e=>e.remoteAddress==='203.0.113.43');
  const stopped=rows.find(e=>e.remoteAddress==='203.0.113.41');
  const restarted=rows.find(e=>e.remoteAddress==='203.0.113.42');
  assert.equal(first.processName,'browser.exe');assert.equal(first.parentProcessName,'explorer.exe');
  assert.equal(reused.processName,'replacement.exe');assert.equal(reused.parentProcessName,'services.exe');
  assert.equal(stopped.processName,'');assert.equal(stopped.parentProcessName,'');
  assert.equal(restarted.processName,'replacement-again.exe');assert.equal(restarted.parentProcessName,'explorer.exe');
  assert.notEqual(first.processStartedAt,reused.processStartedAt);
 }finally{await rm(dir,{recursive:true,force:true});}
});


test('Network summaries keep reused PIDs in separate process instances',()=>{
 const groups=summarizeNetworkEvents([
  {type:'network_connection',pid:7,processName:'first.exe',processStartedAt:'2026-12-18T10:00:00Z',protocol:'TCP',remoteAddress:'203.0.113.50',remotePort:443,observedAt:'2026-12-18T10:01:00Z'},
  {type:'network_connection',pid:7,processName:'second.exe',processStartedAt:'2026-12-18T10:02:00Z',protocol:'TCP',remoteAddress:'203.0.113.50',remotePort:443,observedAt:'2026-12-18T10:03:00Z'}
 ]);
 assert.equal(groups.length,2);
 assert.deepEqual(new Set(groups.map(group=>group.processName)),new Set(['first.exe','second.exe']));
});


test('Endpoint coverage reports process, domain and byte-counter visibility without guessing',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sentinel-coverage-'));
 try{
  const store=new EndpointStore(join(dir,'events.jsonl'),20);
  await store.appendBatch([
   {type:'process_start',pid:1,processName:'browser.exe'},
   {type:'network_connection',pid:1,processName:'browser.exe',protocol:'TCP',remoteAddress:'203.0.113.1',remotePort:443,domain:'one.example',bytesSent:10,bytesReceived:20},
   {type:'network_connection',pid:2,protocol:'TCP',remoteAddress:'203.0.113.2',remotePort:443,domainCandidates:'two.example, three.example'},
   {type:'network_connection',pid:3,processName:'unknown.exe',protocol:'UDP',remoteAddress:'203.0.113.3',remotePort:53}
  ]);
  const coverage=await store.coverage(20);
  assert.equal(coverage.sampleSize,4);
  assert.equal(coverage.network.total,3);
  assert.equal(coverage.network.processAttributed,2);
  assert.equal(coverage.network.processUnattributed,1);
  assert.equal(coverage.network.processAttributionPercent,67);
  assert.equal(coverage.network.domainObserved,1);
  assert.equal(coverage.network.domainAmbiguous,1);
  assert.equal(coverage.network.domainUnresolved,1);
  assert.equal(coverage.network.byteCountersObserved,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('Endpoint coverage API exposes retained telemetry summary',async()=>{
 await withServer(async(base)=>{
  const token='sentinel-coverage-token-'.padEnd(48,'x');
  const intake=await fetch(base+'/api/endpoint/ingest',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({events:[
   {type:'network_connection',pid:5,processName:'browser.exe',protocol:'TCP',remoteAddress:'203.0.113.5',remotePort:443}
  ]})});
  assert.equal(intake.status,202);
  const result=await jsonFetch(base,'/api/endpoint/coverage').then(r=>r.json());
  assert.equal(result.network.total,1);assert.equal(result.network.processAttributed,1);
 },{sensorToken:'sentinel-coverage-token-'.padEnd(48,'x')});
});


test('Endpoint status reports the latest Fibratus service heartbeat separately from event activity',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sentinel-heartbeat-'));
 try{
  const store=new EndpointStore(join(dir,'events.jsonl'),20);
  await store.append({type:'sensor_heartbeat',source:'fibratus-service-watchdog',operation:'service-running',target:'Fibratus Windows service',observedAt:new Date().toISOString()});
  const status=await store.status();
  assert.equal(status.heartbeatState,'service-running');
  assert.equal(status.heartbeatFresh,true);
  assert.ok(status.heartbeatAgeSeconds<90);
  assert.equal(status.lastHeartbeatAt!=null,true);
  assert.equal(status.connected,false);
  assert.equal(status.lastSeenAt,null);
  await store.append({type:'network_connection',pid:22,processName:'browser.exe',protocol:'TCP',remoteAddress:'203.0.113.22',remotePort:443,observedAt:new Date().toISOString()});
  const withActivity=await store.status();
  assert.equal(withActivity.connected,true);
  assert.ok(withActivity.lastSeenAt);

 }finally{await rm(dir,{recursive:true,force:true});}
});


test('ClamAV findings become high-severity review events with file hashes',()=>{
 const findings=evaluateSystemAudit({observedAt:'2026-12-18T10:00:00Z',clamFindings:[
  {filePath:'C:\\\\Users\\\\Alice\\\\Downloads\\\\sample.exe',signature:'Win.Test.Malware',sha256:'A'.repeat(64),observedAt:'2026-12-18T09:59:00Z'}
 ]});
 assert.equal(findings.length,1);
 assert.equal(findings[0].source,'clamav');
 assert.equal(findings[0].category,'clamav');
 assert.equal(findings[0].severity,'high');
 assert.match(findings[0].evidence,/Win.Test.Malware/);
 assert.equal(findings[0].sha256,'a'.repeat(64));
 assert.match(findings[0].recommendation,/does not delete or quarantine/i);
});


test('ClamAV audit intake requires the local sensor token and stores detections',async()=>{
 const token='sentinel-clamav-token-'.padEnd(48,'x');
 await withServer(async(base)=>{
  const denied=await fetch(base+'/api/endpoint/audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snapshot:{clamFindings:[{filePath:'C:\\\\Temp\\\\bad.exe',signature:'Win.Test.Malware'}]}})});
  assert.equal(denied.status,401);
  const accepted=await fetch(base+'/api/endpoint/audit',{method:'POST',headers:{'Content-Type':'application/json','x-sentinel-sensor-token':token},body:JSON.stringify({snapshot:{clamFindings:[{filePath:'C:\\\\Temp\\\\bad.exe',signature:'Win.Test.Malware',sha256:'b'.repeat(64)}]}})});
  assert.equal(accepted.status,202);
  const data=await jsonFetch(base,'/api/endpoint/events?limit=20').then(r=>r.json());
  const finding=data.events.find(event=>event.source==='clamav');
  assert.ok(finding);assert.equal(finding.severity,'high');assert.match(finding.finding,/ClamAV signature match/);
 },{sensorToken:token});
});

