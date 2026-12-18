# SENTINEL Endpoint Security — Architecture Extension

**Status:** Proposed implementation contract  
**Parent project:** Agora Zion / `projects/sentinel/`  
**Compatibility target:** Windows 10 and Windows 11  
**Operating mode:** Always-on local background sensor; dashboard may close  
**Control model:** Observe continuously; response actions require explicit user approval

## 1. Preserve the existing SENTINEL application

This work extends the existing Agora Zion `projects/sentinel/` application. It does not create a second repository, replace the current app with WPF, or alter the separate PrinceAI integration.

Preserve:
- Dependency-light Node.js HTTP server and existing browser UI.
- Existing repository intelligence, ideas, notes, handover, backup/import and local JSON store.
- Loopback-first deployment, current access-key protection for remote hosting, security headers and existing test suite.
- Existing Agora Zion shell navigation and independent workspace data boundaries.

New endpoint-security capabilities belong under the existing `projects/sentinel/` tree and must be added to its current navigation and APIs without breaking the project-memory functions.

## 2. Target architecture

```text
Agora Zion / SENTINEL dashboard (existing browser UI)
                    |
             same-origin local API
                    |
      Existing Node.js SENTINEL server
      - auth and API routing
      - normalized event ingestion
      - local event/query store
      - detection orchestration
      - user-approved response workflow
                    |
       Local Windows sensor adapter
      - background Windows service/agent
      - ETW and Windows Event Log
      - process identity and ancestry
      - network, DNS, file, registry events
      - health, dropped-event and coverage reporting
                    |
       Windows 10 / Windows 11
                    |
      Optional local detection/scanning engines
      - Fibratus or Rustinel sensor integration
      - YARA-X/YARA rule evaluation
      - Microsoft Defender scan orchestration
      - optional ClamAV adapter after license review
      - optional reputation lookups (hash/domain only)
```

The browser dashboard is not the privileged security boundary. The sensor runs locally in the background. The Node service is the local control plane and normalizes sensor events for the existing UI and local store.

### Local access and Agora Zion hosting

A GitHub Pages-hosted Agora Zion page cannot be assumed to have permission to call a privileged local endpoint. Browser local-network permission, CORS, origin allowlists and HTTPS/loopback behavior vary by browser. Therefore:
- The supported initial workflow is to launch SENTINEL locally from its existing Node server and connect it to the local sensor.
- Do not expose the sensor or its control API to the public internet.
- Do not add permissive wildcard CORS.
- An eventual Agora Zion remote-shell bridge must be explicitly opted into, origin-allowlisted, authenticated and limited to read-only queries unless the user separately approves a response action.
- Keep local sensor event data out of Agora Zion's personal archive and other embedded workspaces unless an explicit data-sharing contract is added.

## 3. Technology decisions

### Existing control plane
Keep the current Node.js 22+ application and native browser modules. Do not introduce a second WPF app or duplicate dashboard.

### Sensor
Use a replaceable sensor adapter boundary. Fibratus is the primary Windows ETW integration candidate because it exposes process-attributed network and DNS events and supports JSON HTTP output sinks. Rustinel remains a comparator/reference for event-loss accounting, normalized telemetry and detection architecture. SENTINEL integrates upstream output through an adapter and does not vendor either codebase. Re-verify upstream schema, release integrity and licensing at each packaged release.

The sensor must report:
- process start/stop, image path, signer/hash and parent/ancestor context
- TCP/UDP connection lifecycle and owning process
- DNS observations and attribution confidence
- file and registry activity relevant to persistence
- service, task and driver changes
- event timestamps, source/provider, sensor health and dropped-event counters

### Malware and rule engines
- Microsoft Defender remains the baseline antivirus engine; SENTINEL orchestrates supported scans and reports Defender results.
- YARA-X is the preferred candidate for an optional local custom-rule scanner, subject to Windows build and packaging validation.
- Keep YARA rules as independently licensed rule packs with provenance, hashes, update dates and test fixtures. Do not assume every public YARA rule is redistributable.
- ClamAV is an optional separate scanner adapter, not a replacement for Defender and not embedded into the Node server. Complete GPL obligations and distribution review before bundling or redistributing binaries.
- Never upload user files to online reputation services. Default to hash/domain indicators only, with explicit opt-in and clear disclosure.

### Detection and response
Use a normalized event model and Sigma-style behavioral detections where practical. All detections must include evidence, confidence, severity, rule provenance and false-positive notes. Initial response is user-approved and reversible:
- create a SENTINEL-owned Windows Firewall rule for a selected executable or destination
- remove only rules created by SENTINEL
- never silently alter existing firewall rules
- never automatically disable Defender, firewall, Windows services or critical system processes
- do not claim that a connection's encrypted HTTPS payload was inspected

## 4. Event and data model

Persist endpoint data separately from the existing GitHub project-memory schema. Proposed entities:
- `endpoints`: local machine identity, OS build, sensor version and enrollment state
- `process_instances`: PID plus process creation time, image, command line, signer, hash and ancestry
- `network_events`: process instance, direction, protocol, local/remote endpoint, timestamps and byte counters when available
- `dns_events`: query, response addresses, resolver, timestamp and correlation confidence
- `file_registry_events`: path/key, operation, process and timestamp
- `detections`: rule ID/version, evidence references, severity, confidence and status
- `response_actions`: requested action, approver, result, rollback reference and audit timestamp
- `sensor_health`: provider state, last event, queue depth, dropped events and coverage gaps

Use SQLite for structured local history when the sensor feature is introduced. Keep the existing JSON workspace file for the current ideas/notes/repository data; do not mix high-volume telemetry into that JSON document.

## 5. Trust boundaries and security requirements

1. Sensor-to-server communication is local-only and authenticated; prefer a named pipe or a loopback endpoint with a per-installation secret and strict ACLs.
2. Do not expose privileged operations through an unauthenticated browser route.
3. Separate read-only telemetry queries from privileged response actions.
4. Require explicit confirmation for every block/quarantine action and record the actor, evidence and rollback information.
5. Bound event sizes, queues, retention and query ranges; protect against event floods and disk exhaustion.
6. Use least privilege. Elevate only the sensor component that requires it; keep the UI and ordinary API unprivileged.
7. Sign production binaries and verify downloaded updates/rule packs.
8. Treat process command lines, filenames, DNS names and rule content as untrusted input; escape them in UI and reports.
9. Provide pause, stop, uninstall and data-export controls.
10. Report telemetry coverage gaps honestly; no data must never be presented as proof of safety.

## 6. Rollout phases

### Endpoint Security Phase A — Discovery and integration contract
- Map the existing SENTINEL server, UI, tests and Agora Zion workspace boundaries.
- Evaluate upstream sensors and licenses.
- Define normalized telemetry schema, local IPC and threat data retention.
- Add documentation and architecture decision records only; no privileged changes.

### Phase B — Read-only sensor proof of concept
- Initial polling proof of concept is present at `agent/windows/Start-SentinelSensor.ps1`; it emits process start/stop snapshots, established TCP connection starts and DNS client-cache observations.
- Fibratus ETW bridge is implemented under `src/fibratus.js` and `/api/endpoint/fibratus`. It normalizes supported process, Connect/Accept/Send/Recv, DNS, file and registry events and accepts JSON event batches from a loopback-only HTTP sink. Recent DNS answer IPs are correlated to later network destinations for 15 minutes; only a unique observed domain is attributed, while shared-IP matches are marked ambiguous.
- A starter upstream configuration is provided at `agent/windows/fibratus.yml`; it enables network, DNS, registry and file-I/O event sources, routes JSON only to `127.0.0.1`, and disables Fibratus debug privilege. The installation/service remains an explicit Windows setup step.
- The Node server accepts batches only from loopback with a separately configured 32+ character sensor token. Events are stored in a bounded JSONL file separate from project memory and exposed through read-only dashboard routes.
- This polling collector is a bootstrap, not the final deep sensor. It can miss short-lived activity and does not provide complete DNS query telemetry, byte counters, file/registry events, or ETW-grade coverage.
- Process-instance correlation now maps network events to the matching observed process start/stop record, including parent process name/path. PID reuse is handled by ending the previous instance on stop or a later start; events outside a known live process instance remain unattributed rather than guessed.
- Next: validate the Fibratus event schema against live Windows captures, add event-loss/health reporting, then harden the background service lifecycle.
- Build or package a Windows 10/11 sensor behind the adapter interface.
- Collect process and network connection events, DNS where observable, and sensor-health metrics.
- Run as a foreground diagnostic first; only then install as a background service.
- Add synthetic fixtures and Windows integration tests.
- No firewall changes or quarantine.

### Phase C — Dashboard and event history
- Endpoint timeline now shows Fibratus network send/receive activity, observed DNS answers and process attribution. A grouped network-destination panel summarizes each process/remote endpoint, connection/data event counts, available byte totals and local IOC matches.
- Network-to-domain correlation uses only observed DNS answer IPs from the prior 15 minutes; unique matches are labeled, shared-IP collisions remain ambiguous.
- Add endpoint overview, live connections, application attribution, domain history, traffic counters and event search to the existing SENTINEL UI.
- Add retention, export and privacy settings.
- Keep the existing repository intelligence and memory workflows unchanged.

### Phase D — System audit and detections
- Initial read-only Windows audit is implemented in `agent/windows/Invoke-SentinelSystemAudit.ps1` and `src/detection.js`.
- It checks Defender state/exclusions, firewall profiles, startup Run keys/folders, automatic services and scheduled-task actions. Findings include severity, evidence, local executable hash when available and a recommendation.
- Defender passive/EDR block mode is accounted for to reduce false positives. User-writable auto-start paths and invalid signatures are treated as review signals, not proof of malware.
- Optional YARA-X scan adapter is now available through `agent/windows/Invoke-SentinelYaraScan.ps1`; it accepts user-supplied rules, reports rule provenance and does not quarantine files.
- Continue with local groups, drivers, WMI persistence, DNS/firewall configuration baselines and richer event-log collection.
- Add YARA-X/YARA rule scanning and Sigma-style behavioral rules.
- Add Defender scan orchestration and explainable findings.

### Phase E — User-approved response
- Add application/destination block actions through Windows Firewall.
- Add quarantine only after safe file-handling, restore and audit flows are tested.
- Require explicit approval and provide rollback.

### Phase F — Hardening and release
- Harden IPC ACLs, signing, update verification, retention and recovery.
- Validate Windows 10/11 on clean test machines.
- Verify installer, upgrade, uninstall, pause/resume, offline behavior and rollback.

## 7. Definition of done for the first endpoint milestone

- Existing SENTINEL project tests and Agora Zion checks remain green.
- No changes to existing personal archive schemas or embedded workspace storage.
- Sensor can be stopped without damaging Windows networking.
- Every network event is attributed to a process instance or explicitly marked unattributed.
- DNS-to-connection correlation includes confidence and never fabricates a domain. A shared IP with multiple recent DNS names remains ambiguous.
- Byte counts are labeled with their measurement source and limitations.
- Sensor reports dropped events and coverage gaps.
- No external network requests occur except explicitly enabled reputation checks.
- No firewall rules, files or services are modified by the read-only milestone.
