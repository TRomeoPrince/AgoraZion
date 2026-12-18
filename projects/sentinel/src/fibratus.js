const clean = value => typeof value === 'string' ? value.trim() : '';
const pick = (objects, keys) => {
  for (const object of objects) {
    if (!object || typeof object !== 'object') continue;
    for (const key of keys) {
      const value = object[key];
      if (value !== undefined && value !== null && value !== '') return value;
    }
  }
  return undefined;
};
const number = value => {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return null;
};
const nameOf = value => clean(value).split(/[\\/]/).filter(Boolean).at(-1) || '';

export function normalizeFibratusEvent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const params = raw.params || raw.Params || raw.parameters || raw.Parameters || {};
  const process = raw.process || raw.Process || {};
  const candidates = [params, raw, process];
  const eventName = clean(pick([raw], ['name','Name','type','Type','eventName','EventName'])).toLowerCase();
  const pid = number(pick([raw, process, params], ['pid','Pid','processId','ProcessId']));
  const parentPid = number(pick([process, raw, params], ['ppid','Ppid','parentPid','ParentPid']));
  const processPath = clean(pick([process, raw, params], ['exe','Exe','path','Path','image','Image','pexe','Pexe']));
  const processName = clean(pick([process], ['name','Name','pname','Pname'])) || clean(pick([raw, params], ['processName','ProcessName','pname','Pname'])) || nameOf(processPath);
  const observedAt = pick([raw], ['timestamp','Timestamp','time','Time','observedAt']);
  const common = {
    source: 'fibratus-etw',
    observedAt: typeof observedAt === 'string' ? observedAt : undefined,
    pid, parentPid, processName, processPath,
    providerEvent: eventName.slice(0,100),
    category: clean(pick([raw], ['category','Category'])).slice(0,80),
  };

  if (['createprocess','processstart','process_start'].includes(eventName)) return { ...common, type:'process_start' };
  if (['terminateprocess','processstop','process_stop'].includes(eventName)) return { ...common, type:'process_stop' };

  if (['connect','accept','reconnect','send','recv','disconnect','retransmit','networkconnect','network_connection'].includes(eventName)) {
    const remoteAddress = clean(pick(candidates, ['dip','Dip','remoteAddress','RemoteAddress','destinationAddress']));
    const localAddress = clean(pick(candidates, ['sip','Sip','localAddress','LocalAddress','sourceAddress']));
    const protocol = clean(pick(candidates, ['l4_proto','L4Proto','protocol','Protocol'])).toUpperCase();
    const remotePort = number(pick(candidates, ['dport','Dport','remotePort','RemotePort']));
    const localPort = number(pick(candidates, ['sport','Sport','localPort','LocalPort']));
    if (!remoteAddress || !protocol) return null;
    const size = number(pick(candidates, ['size','Size','data_size','DataSize','io_size','IoSize','length','Length']));
    return { ...common, type:'network_connection', remoteAddress, localAddress, remotePort, localPort, protocol,
      operation:eventName, bytesSent:eventName==='send'?size:null, bytesReceived:eventName==='recv'?size:null,
      direction: ['accept','recv'].includes(eventName) ? 'inbound' : ['connect','send'].includes(eventName) ? 'outbound' : 'unknown' };
  }

  if (['querydns','replydns','dns_query','dns_reply'].includes(eventName)) {
    const query = clean(pick(candidates, ['name','Name','query','Query','domain','Domain']));
    if (!query) return null;
    const answers = pick(candidates, ['answers','Answers']);
    const resultCode = clean(pick(candidates, ['rcode','Rcode','resultCode','ResultCode']));
    return { ...common, type:'dns_query', query, answers, resultCode, operation:eventName };
  }

  if (['createfile','writefile','readfile','deletefile','renamefile','setfileinformation','closefile'].includes(eventName)) {
    const target = clean(pick(candidates, ['file_path','FilePath','path','Path','name','Name']));
    return target ? { ...common, type:'file_event', target, operation:eventName } : null;
  }

  if (/^(reg|registry)/.test(eventName)) {
    const target = clean(pick(candidates, ['reg_path','RegPath','key_path','KeyPath','path','Path','key','Key']));
    return target ? { ...common, type:'registry_event', target, operation:eventName } : null;
  }

  return null;
}
