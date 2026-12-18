import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';

const TYPES = new Set(['process_start','process_stop','network_connection','dns_query','file_event','registry_event','system_audit','sensor_heartbeat']);
const text = (value, max=512) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max) : '';
const integer = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

export function normalizeEndpointEvent(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !TYPES.has(input.type)) return null;
  const observedAt = typeof input.observedAt === 'string' && Number.isFinite(Date.parse(input.observedAt))
    ? new Date(input.observedAt).toISOString() : new Date().toISOString();
  const event = {
    id: randomUUID(), type: input.type, observedAt,
    source: text(input.source || 'local-sensor', 80),
    pid: integer(input.pid), processName: text(input.processName, 260),
    processPath: text(input.processPath, 1024), parentPid: integer(input.parentPid),
    parentProcessName: text(input.parentProcessName, 260), parentProcessPath: text(input.parentProcessPath, 1024),
    processStartedAt: typeof input.processStartedAt === 'string' && Number.isFinite(Date.parse(input.processStartedAt)) ? new Date(input.processStartedAt).toISOString() : '',
    protocol: text(input.protocol, 12).toUpperCase(),
    direction: ['inbound','outbound','unknown'].includes(input.direction) ? input.direction : 'unknown',
    localAddress: text(input.localAddress, 64), localPort: integer(input.localPort),
    remoteAddress: text(input.remoteAddress, 64), remotePort: integer(input.remotePort),
    domain: text(input.domain, 253).toLowerCase(), domainCandidates: text(input.domainCandidates, 1024), domainConfidence: text(input.domainConfidence, 40), query: text(input.query, 253).toLowerCase(),
    operation: text(input.operation, 80), target: text(input.target, 1024),
    answers: text(Array.isArray(input.answers) ? input.answers.join(', ') : input.answers, 1024),
    resultCode: text(input.resultCode, 40), providerEvent: text(input.providerEvent, 100), category: text(input.category, 80),
    severity: ['critical','high','medium','low','info','unknown'].includes(input.severity) ? input.severity : '',
    finding: text(input.finding, 260), sha256: text(input.sha256, 64).toLowerCase(), evidence: text(input.evidence, 1800), recommendation: text(input.recommendation, 1000),
    bytesSent: integer(input.bytesSent), bytesReceived: integer(input.bytesReceived),
  };
  if (event.type === 'network_connection' && (!event.remoteAddress || !event.protocol)) return null;
  if (event.type === 'dns_query' && !event.query) return null;
  if (event.type === 'system_audit' && !event.finding) return null;
  return event;
}


export function summarizeNetworkEvents(events=[]) {
  const groups=new Map();
  for(const event of events) {
    if(event.type!=='network_connection'||!event.remoteAddress)continue;
    const key=[event.pid??'unknown',event.processStartedAt||'',event.remoteAddress,event.remotePort??'',event.protocol||''].join('|');
    let group=groups.get(key);
    if(!group){
      group={id:key,pid:event.pid,processStartedAt:event.processStartedAt||'',processName:event.processName,processPath:event.processPath,parentProcessName:event.parentProcessName||'',parentProcessPath:event.parentProcessPath||'',domain:event.domain||'',domainCandidates:event.domainCandidates||'',
        remoteAddress:event.remoteAddress,remotePort:event.remotePort,protocol:event.protocol,direction:event.direction||'unknown',
        connectionCount:0,dataEventCount:0,eventCount:0,bytesSent:0,bytesReceived:0,firstSeenAt:event.observedAt,lastSeenAt:event.observedAt,
        source:event.source||'sensor',threatIntel:[]};
      groups.set(key,group);
    }
    group.eventCount++;
    if(!event.operation||['connect','accept','reconnect','networkconnect'].includes(event.operation))group.connectionCount++;
    if(['send','recv'].includes(event.operation))group.dataEventCount++;
    group.bytesSent+=Number.isSafeInteger(event.bytesSent)?event.bytesSent:0;
    group.bytesReceived+=Number.isSafeInteger(event.bytesReceived)?event.bytesReceived:0;
    if(event.domain){group.domain=event.domain;group.domainCandidates='';}
    if(event.processName)group.processName=event.processName;
    if(event.processPath)group.processPath=event.processPath;
    if(event.parentProcessName)group.parentProcessName=event.parentProcessName;
    if(event.parentProcessPath)group.parentProcessPath=event.parentProcessPath;
    if(event.direction&&event.direction!=='unknown')group.direction=event.direction;
    if(event.domainCandidates&&!group.domain)group.domainCandidates=event.domainCandidates;
    if(Date.parse(event.observedAt)<Date.parse(group.firstSeenAt))group.firstSeenAt=event.observedAt;
    if(Date.parse(event.observedAt)>Date.parse(group.lastSeenAt))group.lastSeenAt=event.observedAt;
    if(event.threatIntel?.length)group.threatIntel.push(...event.threatIntel);
  }
  return [...groups.values()].map(group=>{
    const seen=new Set();
    group.threatIntel=group.threatIntel.filter(item=>{const key=item.id||item.type+':'+item.value+':'+item.source;if(seen.has(key))return false;seen.add(key);return true;}).slice(0,10);
    return group;
  }).sort((a,b)=>Date.parse(b.lastSeenAt)-Date.parse(a.lastSeenAt)).slice(0,100);
}

export class EndpointStore {
  constructor(file, limit=5000) { this.file=file; this.limit=limit; this.queue=Promise.resolve(); }
  async list(limit=200) {
    let raw=''; try { raw=await readFile(this.file,'utf8'); } catch (e) { if(e.code!=='ENOENT') throw e; }
    const rows=raw.split('\n').filter(Boolean).flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
    rows.sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt));
    const activeProcesses=new Map();
    for (const event of rows) {
      const at=Date.parse(event.observedAt);
      if(!Number.isFinite(at))continue;
      const current=event.pid==null?null:activeProcesses.get(event.pid);
      if(event.type!=='process_start'&&current && at>=current.startedAt){
        event.processName=event.processName||current.processName;
        event.processPath=event.processPath||current.processPath;
        event.parentPid=event.parentPid??current.parentPid;
        event.parentProcessName=event.parentProcessName||current.parentProcessName;
        event.parentProcessPath=event.parentProcessPath||current.parentProcessPath;
        event.processStartedAt=event.processStartedAt||current.startedAtIso;
      }
      if(event.parentPid!=null){
        const parent=activeProcesses.get(event.parentPid);
        if(parent){
          event.parentProcessName=event.parentProcessName||parent.processName;
          event.parentProcessPath=event.parentProcessPath||parent.processPath;
        }
      }
      if(event.type==='process_start'&&event.pid!=null){
        event.processStartedAt=event.observedAt;
        activeProcesses.set(event.pid,{
          processName:event.processName,processPath:event.processPath,parentPid:event.parentPid,
          parentProcessName:event.parentProcessName,parentProcessPath:event.parentProcessPath,startedAt:at,startedAtIso:event.observedAt
        });
      } else if(event.type==='process_stop'&&event.pid!=null&&current){
        activeProcesses.delete(event.pid);
      }
    }
    const dnsByIp=new Map();
    for (const event of rows) {
      const at=Date.parse(event.observedAt);
      if (!Number.isFinite(at)) continue;
      if (event.type==='dns_query' && event.answers) {
        for (const answer of String(event.answers).split(',').map(value=>value.trim()).filter(value=>isIP(value))) {
          const entries=(dnsByIp.get(answer)||[]).filter(item=>at-item.at<=15*60*1000);
          entries.push({domain:event.query,at});
          dnsByIp.set(answer,entries);
        }
      } else if (event.type==='network_connection' && !event.domain && isIP(event.remoteAddress)) {
        const matches=(dnsByIp.get(event.remoteAddress)||[]).filter(item=>at>=item.at&&at-item.at<=15*60*1000);
        const domains=[...new Set(matches.map(item=>item.domain))];
        if (domains.length===1) { event.domain=domains[0]; event.domainConfidence='dns-answer-match'; }
        else if (domains.length>1) { event.domainCandidates=domains.slice(0,8).join(', '); event.domainConfidence='ambiguous-shared-ip'; }
      }
    }
    return rows.slice(-Math.min(Math.max(Number(limit)||200,1),1000)).reverse();
  }
  async append(input) {
    const [event] = await this.appendBatch([input]);
    return event;
  }
  async appendBatch(items) {
    if(!Array.isArray(items)||items.length<1||items.length>100) throw Object.assign(new Error('Send between 1 and 100 events per batch.'),{status:400});
    const events=items.map(normalizeEndpointEvent);
    if(events.some(event=>!event)) throw Object.assign(new Error('Batch contains an unsupported or incomplete endpoint event.'),{status:400});
    const write=async()=>{
      await mkdir(dirname(this.file),{recursive:true});
      let existing='';
      try { existing=await readFile(this.file,'utf8'); } catch(e) { if(e.code!=='ENOENT') throw e; }
      const lines=existing.split('\n').filter(Boolean);
      const additions=events.map(event=>JSON.stringify(event));
      if(lines.length+additions.length>this.limit) {
        const kept=lines.concat(additions).slice(-this.limit);
        const temp=this.file+'.tmp';
        await writeFile(temp,kept.join('\n')+'\n',{encoding:'utf8',mode:0o600});
        await rename(temp,this.file);
      } else {
        await appendFile(this.file,additions.join('\n')+'\n',{encoding:'utf8',mode:0o600});
      }
      return events;
    };
    const task=this.queue.then(write,write); this.queue=task.catch(()=>{}); return task;
  }

  async coverage(limit=1000) {
    const events=await this.list(limit);
    const network=events.filter(event=>event.type==='network_connection');
    const attributed=network.filter(event=>event.pid!=null&&!!event.processName);
    const domains=network.filter(event=>!!event.domain);
    const ambiguous=network.filter(event=>!event.domain&&!!event.domainCandidates);
    const bytes=network.filter(event=>event.bytesSent!=null||event.bytesReceived!=null);
    const count=items=>items.length;
    const percent=(value,total)=>total?Math.round(value/total*100):null;
    const eventCounts={};
    for(const event of events)eventCounts[event.type]=(eventCounts[event.type]||0)+1;
    return {
      sampleSize:events.length,
      lastEventAt:events[0]?.observedAt||null,
      oldestEventAt:events.at(-1)?.observedAt||null,
      eventCounts,
      network:{
        total:count(network),
        processAttributed:count(attributed),
        processUnattributed:count(network)-count(attributed),
        processAttributionPercent:percent(count(attributed),count(network)),
        domainObserved:count(domains),
        domainAmbiguous:count(ambiguous),
        domainUnresolved:count(network)-count(domains)-count(ambiguous),
        domainObservationPercent:percent(count(domains),count(network)),
        byteCountersObserved:count(bytes),
        byteCounterCoveragePercent:percent(count(bytes),count(network))
      }
    };
  }

  async status() {
    const events=await this.list(1000), activity=events.find(e=>e.type!=='sensor_heartbeat')||null;
    const heartbeat=events.find(e=>e.type==='sensor_heartbeat')||null;
    const lastSeenAt=activity?.observedAt||null;
    const age=lastSeenAt?Date.now()-Date.parse(lastSeenAt):Infinity;
    const heartbeatAge=heartbeat?.observedAt?Math.max(0,Math.floor((Date.now()-Date.parse(heartbeat.observedAt))/1000)):null;
    return { connected:age<45000, lastSeenAt, lastHeartbeatAt:heartbeat?.observedAt||null, heartbeatState:heartbeat?.operation||'', heartbeatFresh:heartbeatAge!=null&&heartbeatAge<90, heartbeatAgeSeconds:heartbeatAge, eventCount:events.length, source:activity?.source||null, mode:'read-only telemetry intake' };
  }
}
