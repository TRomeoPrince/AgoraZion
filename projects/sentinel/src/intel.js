import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';
import { randomUUID } from 'node:crypto';

const TYPES=new Set(['domain','ip','sha256','url']);
const clean=(value,max=512)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
const validDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;

export function normalizeIndicator(input) {
  if(!input||typeof input!=='object'||Array.isArray(input)) return null;
  const type=clean(input.type,20).toLowerCase();
  if(!TYPES.has(type)) return null;
  let value=clean(input.value,2048);
  if(type==='domain') {
    value=domainToASCII(value.replace(/^\.+|\.+$/g,'').toLowerCase());
    if(!value||value.length>253||!value.includes('.')||value.split('.').some(label=>!label||label.length>63)) return null;
  } else if(type==='ip') {
    if(!isIP(value)) return null;
  } else if(type==='sha256') {
    value=value.toLowerCase();
    if(!/^[a-f0-9]{64}$/.test(value)) return null;
  } else if(type==='url') {
    try {
      const parsed=new URL(value);
      if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password) return null;
      value=parsed.toString().slice(0,2048);
    } catch { return null; }
  }
  const confidence=clean(input.confidence,16).toLowerCase();
  return {
    id:clean(input.id,80)||randomUUID(),type,value,
    source:clean(input.source||'local-import',100),
    threatType:clean(input.threatType||input.threat,120),
    malwareFamily:clean(input.malwareFamily,120),
    confidence:['high','medium','low','unknown'].includes(confidence)?confidence:'unknown',
    firstSeen:validDate(input.firstSeen),lastSeen:validDate(input.lastSeen),
    expiresAt:validDate(input.expiresAt),reference:clean(input.reference,1024),
    importedAt:new Date().toISOString()
  };
}

export class IntelStore {
  constructor(file,limit=100000){this.file=file;this.limit=limit;this.queue=Promise.resolve();}
  async read(){
    try{
      const parsed=JSON.parse(await readFile(this.file,'utf8'));
      return Array.isArray(parsed.indicators)?parsed.indicators:[];
    }catch(e){if(e.code==='ENOENT')return [];throw e;}
  }
  async importBatch(items){
    if(!Array.isArray(items)||items.length<1||items.length>5000)throw Object.assign(new Error('Import between 1 and 5,000 indicators per batch.'),{status:400});
    const normalized=items.map(normalizeIndicator).filter(Boolean);
    const task=this.queue.then(async()=>{
      await mkdir(dirname(this.file),{recursive:true});
      const existing=await this.read();
      const map=new Map(existing.map(item=>[`${item.type}:${item.value}:${item.source}`,item]));
      let added=0,updated=0;
      for(const item of normalized){
        const key=`${item.type}:${item.value}:${item.source}`;
        if(map.has(key))updated++;else added++;
        map.set(key,{...map.get(key),...item});
      }
      const indicators=[...map.values()].slice(-this.limit);
      const temp=this.file+'.tmp';
      await writeFile(temp,JSON.stringify({version:1,updatedAt:new Date().toISOString(),indicators},null,2)+'\n',{encoding:'utf8',mode:0o600});
      await rename(temp,this.file);
      return {added,updated,ignored:items.length-normalized.length,total:indicators.length,sourceCount:new Set(indicators.map(i=>i.source)).size};
    });
    this.queue=task.catch(()=>{});
    return task;
  }
  async lookup(type,value){
    const normalized=normalizeIndicator({type,value,source:'lookup'});
    if(!normalized)return [];
    const now=Date.now(), indicators=await this.read();
    return indicators.filter(item=>{
      if(item.expiresAt&&Date.parse(item.expiresAt)<=now)return false;
      if(item.type!==type)return false;
      if(type==='domain')return normalized.value===item.value||normalized.value.endsWith('.'+item.value);
      return normalized.value===item.value;
    }).slice(0,10);
  }
  async matchEvent(event,indicatorSnapshot){
    const queries=[];
    if(event.domain)queries.push(['domain',event.domain]);
    if(event.query)queries.push(['domain',event.query]);
    if(event.remoteAddress)queries.push(['ip',event.remoteAddress]);
    if(event.sha256)queries.push(['sha256',event.sha256]);
    for(const candidate of clean(event.domainCandidates,1024).split(',').map(v=>v.trim()).filter(Boolean))queries.push(['domain',candidate]);
    if(!queries.length)return [];
    const indicators=indicatorSnapshot||await this.read(),now=Date.now(),matches=[];
    for(const [type,value] of queries){
      const normalized=normalizeIndicator({type,value,source:'lookup'});
      if(!normalized)continue;
      for(const item of indicators){
        if(item.expiresAt&&Date.parse(item.expiresAt)<=now)continue;
        if(item.type!==type)continue;
        const matched=type==='domain'
          ? normalized.value===item.value||normalized.value.endsWith('.'+item.value)
          : normalized.value===item.value;
        if(matched)matches.push(item);
      }
    }
    const seen=new Set();
    return matches.filter(item=>{const key=item.id||item.value+item.source;if(seen.has(key))return false;seen.add(key);return true;}).slice(0,10);
  }
  async enrichEvents(events){
    const indicators=await this.read();
    return Promise.all(events.map(async event=>{
      const threatIntel=await this.matchEvent(event,indicators);
      return threatIntel.length?{...event,threatIntel}:event;
    }));
  }
  async status(){
    const indicators=await this.read(),active=indicators.filter(item=>!item.expiresAt||Date.parse(item.expiresAt)>Date.now());
    return {total:indicators.length,active:active.length,expired:indicators.length-active.length,sources:[...new Set(indicators.map(i=>i.source))].sort(),updatedAt:indicators.reduce((latest,item)=>item.importedAt>latest?item.importedAt:latest,'')||null};
  }
}
