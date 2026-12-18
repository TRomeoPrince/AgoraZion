const str = value => typeof value === 'string' ? value.trim() : '';
const array = value => Array.isArray(value) ? value : [];
const userWritable = value => /(?:\\users\\[^\\]+\\(?:appdata|downloads|desktop)|\\windows\\temp|\\temp\\|%temp%|%localappdata%)/i.test(str(value));
const invalidSignature = value => str(value)==='HashMismatch';
const untrustedSignature = value => str(value)==='NotTrusted';

function finding(category, severity, title, target, evidence, recommendation, observedAt, sha256='', source='sentinel-system-audit') {
  return { type:'system_audit', source, observedAt, category, severity, finding:title, sha256:str(sha256).toLowerCase(),
    target:str(target).slice(0,1024), evidence:str(evidence).slice(0,1800), recommendation:str(recommendation).slice(0,1000) };
}

export function evaluateSystemAudit(snapshot = {}) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) snapshot = {};
  const observedAt = typeof snapshot.observedAt === 'string' && Number.isFinite(Date.parse(snapshot.observedAt))
    ? new Date(snapshot.observedAt).toISOString() : new Date().toISOString();
  const results=[];
  const defender=snapshot.defender||{};
  if (defender.available === false) {
    results.push(finding('defender','unknown','Microsoft Defender status could not be read','Microsoft Defender',defender.error||'Defender status cmdlet unavailable','Check Windows Security and confirm Microsoft Defender is installed and accessible.',observedAt));
  } else {
    const passiveMode = /passive|edr block mode/i.test(str(defender.runningMode));
    if (defender.antivirusEnabled === false && !passiveMode) results.push(finding('defender','high','Antivirus protection is disabled','Microsoft Defender','AntivirusEnabled=false','Open Windows Security and restore active antivirus protection.',observedAt));
    if (defender.realTimeProtectionEnabled === false && !passiveMode) results.push(finding('defender','high','Real-time protection is disabled','Microsoft Defender','RealTimeProtectionEnabled=false','Re-enable real-time protection in Windows Security and investigate why it was disabled.',observedAt));
    if (defender.behaviorMonitorEnabled === false) results.push(finding('defender','medium','Behavior monitoring is disabled','Microsoft Defender','BehaviorMonitorEnabled=false','Review Defender protection settings and enable behavior monitoring if supported.',observedAt));
  }
  for (const profile of array(snapshot.firewallProfiles)) {
    if (profile && profile.enabled === false) results.push(finding('firewall','high','Windows Firewall profile is disabled',profile.name||'Firewall profile',`Enabled=false; profile=${str(profile.name)}`,'Review the firewall profile and re-enable it unless there is a documented managed-network policy.',observedAt));
  }
  const exclusions=array(snapshot.exclusions);
  if (exclusions.length) results.push(finding('defender','low','Microsoft Defender exclusions are configured','Defender exclusions',exclusions.slice(0,20).join('; '),'Verify every exclusion is intentional, narrowly scoped and still required.',observedAt));
  for (const threat of array(snapshot.threats).slice(0,20)) {
    const name=str(threat.name||threat.threatName||'Recorded threat');
    const resource=str(threat.resource||threat.path||'');
    const action=str(threat.action||threat.actionSuccess||'');
    results.push(finding('defender','medium','Microsoft Defender has a recorded threat detection',resource||name,`Threat=${name}; action=${action}`,'Review Protection history and confirm the threat was successfully remediated.',observedAt));
  }
  for (const match of array(snapshot.yaraFindings).slice(0,50)) {
    const rules=array(match.rules);
    for (const rule of rules.slice(0,20)) {
      const metadata=rule.metadata&&typeof rule.metadata==='object'?rule.metadata:{};
      const requested=str(metadata.severity||metadata.Severity).toLowerCase();
      const severity=['critical','high','medium','low'].includes(requested)?requested:'medium';
      const identifier=str(rule.identifier||rule.name||'unnamed-rule');
      const namespace=str(rule.namespace||'default');
      const details=JSON.stringify(metadata).slice(0,1200);
      results.push(finding('yara',severity,'YARA-X rule matched: '+identifier,match.path||'Scanned file',`rule=${identifier}; namespace=${namespace}; metadata=${details}`,'Inspect the matched file and rule provenance. Confirm the match before taking action; SENTINEL does not automatically quarantine or delete files.',observedAt,match.sha256));
    }
  }
  if (snapshot.yaraScanCompleted === true && !array(snapshot.yaraFindings).length) {
    results.push(finding('yara','info','YARA-X scan completed; no supplied rules matched',snapshot.yaraTarget||'Selected target','YARA-X completed the requested scan and returned no rule matches.','This is not proof that the target is clean. Rule coverage depends on the supplied rule pack and scan limits.',observedAt));
  }

  for (const match of array(snapshot.clamFindings).slice(0,100)) {
    const filePath=str(match.filePath||match.path);
    const signature=str(match.signature||match.name||'ClamAV signature match');
    if(!filePath)continue;
    const sha256=str(match.sha256).toLowerCase();
    const observed=typeof match.observedAt==='string'&&Number.isFinite(Date.parse(match.observedAt))?match.observedAt:observedAt;
    results.push(finding('clamav','high','ClamAV signature match — verify detection',filePath,
      `engine=ClamAV; signature=${signature}; sha256=${sha256||'not available'}`,
      'Do not open the file. Verify the detection and signature, then use Windows Security or an approved response process to isolate it. SENTINEL does not delete or quarantine files.',
      observed,sha256,'clamav'));
  }
\n  const persistence=[
    ...array(snapshot.startupEntries).map(item=>({...item,kind:item.kind||'startup'})),
    ...array(snapshot.scheduledTasks).map(item=>({...item,kind:item.kind||'scheduled-task'})),
    ...array(snapshot.services).map(item=>({...item,kind:item.kind||'service'})),
  ];
  for (const item of persistence) {
    const command=str(item.command||item.path||item.imagePath);
    if (!command) continue;
    const writable=userWritable(command);
    const badSignature=invalidSignature(item.signatureStatus);
    const untrusted=untrustedSignature(item.signatureStatus);
    if (!writable&&!badSignature&&!untrusted) continue;
    const severity=badSignature?'high':'medium';
    const title=badSignature?'Auto-start executable signature hash does not match':untrusted?'Auto-start item has an untrusted publisher':'Auto-start item launches from a user-writable location';
    const evidence=[`kind=${str(item.kind)}`,`name=${str(item.name)}`,`signature=${str(item.signatureStatus)||'not checked'}`,`sha256=${str(item.sha256)}`,`command=${command}`].join('; ');
    results.push(finding('persistence',severity,title,item.name||command,evidence,'Verify the publisher and reason for persistence. If unexpected, investigate the file and its parent process before disabling or removing anything.',observedAt,item.sha256));
  }

  // Event records are reduced to allowlisted metadata by the Windows collector.
  // Raw messages and PowerShell script-block contents are intentionally excluded.
  for (const item of array(snapshot.eventLogFindings).slice(0,100)) {
    const log=str(item.logName), id=Number(item.eventId), provider=str(item.provider)||log;
    const user=str(item.user), ip=str(item.ipAddress), service=str(item.serviceName), task=str(item.taskName), process=str(item.processName);
    const context=[log&&'log='+log,Number.isInteger(id)&&'eventId='+id,item.recordId!=null&&'recordId='+str(item.recordId),user&&'user='+user,ip&&'ip='+ip,service&&'service='+service,task&&'task='+task,process&&'process='+process].filter(Boolean).join('; ');
    let severity='info', title='Windows event recorded', recommendation='Review this event in Windows Event Viewer if it is unexpected.';
    if(log==='Microsoft-Windows-Windows Defender/Operational'&&id===1116){severity='high';title='Microsoft Defender reported a threat';recommendation='Open Windows Security Protection history and confirm the threat was contained or remediated.';}
    else if(log==='Microsoft-Windows-Windows Defender/Operational'&&id===5001){severity='high';title='Microsoft Defender real-time protection was disabled';recommendation='Check Windows Security and investigate what changed the protection setting.';}
    else if(log==='Microsoft-Windows-Windows Defender/Operational'&&id===5007){severity='medium';title='Microsoft Defender configuration changed';recommendation='Review the change in Defender Operational history and verify it was authorized.';}
    else if(log==='Microsoft-Windows-Windows Defender/Operational'&&id===1117){severity='info';title='Microsoft Defender took action on a detected threat';recommendation='Confirm the recorded action succeeded and review the related detection.';}
    else if(log==='Security'&&id===4625){severity='medium';title='Failed Windows sign-in attempt';recommendation='Check whether the account and source address are expected. A single failure does not establish a brute-force attack.';}
    else if(log==='System'&&id===7045){severity='medium';title='A Windows service was installed';recommendation='Verify the service name, executable path and installing account. Investigate if it was not expected.';}
    else if(log==='Microsoft-Windows-TaskScheduler/Operational'&&id===106){severity='medium';title='A scheduled task was registered';recommendation='Verify the task name, trigger and action in Task Scheduler.';}
    else if(log==='Microsoft-Windows-TaskScheduler/Operational'&&id===140){severity='low';title='A scheduled task was updated';recommendation='Confirm the task change was expected.';}
    else if(log==='Microsoft-Windows-TaskScheduler/Operational'&&id===141){severity='info';title='A scheduled task was deleted';recommendation='Check the task history if the deletion was unexpected.';}
    else if(log==='Microsoft-Windows-PowerShell/Operational'&&[4103,4104].includes(id)){severity='info';title='PowerShell logging event observed (script content omitted)';recommendation='Review the corresponding event locally in Event Viewer if the activity is unexpected.';}
    results.push(finding('windows-event',severity,title,service||task||process||ip||provider,context||('provider='+provider),recommendation,typeof item.observedAt==='string'&&Number.isFinite(Date.parse(item.observedAt))?item.observedAt:observedAt));
  }

  if (!results.length) results.push(finding('audit','info','Audit completed; no configured high-risk checks matched','Windows endpoint','Defender, firewall and available persistence inventory were evaluated. This is not proof that the device is clean.','Review the inventory and run a full Microsoft Defender scan if compromise is suspected.',observedAt));
  return results.slice(0,100);
}
