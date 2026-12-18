import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

const TYPES = new Set(['process_start','process_stop','network_connection','dns_query','file_event','registry_event','sensor_heartbeat']);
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
    protocol: text(input.protocol, 12).toUpperCase(),
    direction: ['inbound','outbound','unknown'].includes(input.direction) ? input.direction : 'unknown',
    localAddress: text(input.localAddress, 64), localPort: integer(input.localPort),
    remoteAddress: text(input.remoteAddress, 64), remotePort: integer(input.remotePort),
    domain: text(input.domain, 253).toLowerCase(), query: text(input.query, 253).toLowerCase(),
    operation: text(input.operation, 80), target: text(input.target, 1024),
    answers: text(Array.isArray(input.answers) ? input.answers.join(', ') : input.answers, 1024),
    resultCode: text(input.resultCode, 40), providerEvent: text(input.providerEvent, 100), category: text(input.category, 80),
    bytesSent: integer(input.bytesSent), bytesReceived: integer(input.bytesReceived),
  };
  if (event.type === 'network_connection' && (!event.remoteAddress || !event.protocol)) return null;
  if (event.type === 'dns_query' && !event.query) return null;
  return event;
}

export class EndpointStore {
  constructor(file, limit=5000) { this.file=file; this.limit=limit; this.queue=Promise.resolve(); }
  async list(limit=200) {
    let raw=''; try { raw=await readFile(this.file,'utf8'); } catch (e) { if(e.code!=='ENOENT') throw e; }
    return raw.split('\n').filter(Boolean).slice(-Math.min(Math.max(Number(limit)||200,1),1000)).reverse().flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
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
      const lines=existing.split('\\n').filter(Boolean);
      const additions=events.map(event=>JSON.stringify(event));
      if(lines.length+additions.length>this.limit) {
        const kept=lines.concat(additions).slice(-this.limit);
        const temp=this.file+'.tmp';
        await writeFile(temp,kept.join('\\n')+'\\n',{encoding:'utf8',mode:0o600});
        await rename(temp,this.file);
      } else {
        await appendFile(this.file,additions.join('\\n')+'\\n',{encoding:'utf8',mode:0o600});
      }
      return events;
    };
    const task=this.queue.then(write,write); this.queue=task.catch(()=>{}); return task;
  }
  async status() {
    const events=await this.list(1000), latest=events[0]||null;
    const heartbeat=events.find(e=>e.type==='sensor_heartbeat')||null;
    const lastSeenAt=latest?.observedAt||null;
    const age=lastSeenAt?Date.now()-Date.parse(lastSeenAt):Infinity;
    return { connected:age<45000, lastSeenAt, lastHeartbeatAt:heartbeat?.observedAt||null, eventCount:events.length, source:latest?.source||null, mode:'read-only telemetry intake' };
  }
}
