# SENTINEL Endpoint Security — Upstream Reference Review

This document records how the supplied projects inform the design. They are references and candidate integrations, not permission to copy code or redistribute their binaries/rules without license and provenance review.

| Reference | Relevant capability | Proposed use in SENTINEL | Decision / caution |
|---|---|---|---|
| [Fibratus](https://github.com/rabbitstack/fibratus) | Windows ETW security sensor, process/memory/network telemetry, behavioral rules and YARA memory scanning | Primary Windows sensor candidate; study its event pipeline and rule format | Strong fit for Windows 10/11. Verify exact Apache-2.0 license, release provenance, required privileges, supported outputs and service behavior before packaging. |
| [Rustinel](https://github.com/Karib0u/rustinel) | Cross-platform native telemetry with Sigma, YARA and IOC rules; local alerts and replay | Alternative sensor candidate and normalized event/rule model reference | Apache-2.0 reported by repository. Compare Windows coverage and operational maturity against Fibratus; do not run two full sensors by default. |
| [Wazuh](https://github.com/wazuh/wazuh) | Modular endpoint agent, inventory, log collection, file integrity, security configuration and central analysis | Architecture reference for modular collectors, health, inventory and policy checks | Full Wazuh manager/indexer stack is excessive for a single-PC local-first product. Its mixed GPL-2.0 / AGPL-3.0 licensing requires careful review before code reuse. |
| [ClamAV](https://github.com/Cisco-Talos/clamav) | Signature-based file scanning | Optional separate on-demand scan adapter | Not a real-time EDR by itself. GPL licensing/distribution obligations need review; keep Defender as baseline. |
| [YARA](https://github.com/VirusTotal/yara) | Rule-based pattern matching for files and memory | Rule ecosystem and compatibility reference | Rule packs have their own provenance/licensing; avoid assuming every community rule can be redistributed. |
| [YARA-X](https://github.com/VirusTotal/yara-x) | Modern Rust rewrite of YARA | Preferred candidate for a local rule-scanning adapter | BSD-3-Clause license observed in repository LICENSE; verify Windows packaging, rule compatibility and engine maturity. |
| [OpenEDR](https://github.com/ComodoSecurity/openedr) | Endpoint detection/response architecture and deeper system telemetry | Research reference for response and sensor boundaries | Do not import driver/kernel components in early phases; review current maintenance, compatibility and exact license before any adoption. |
| [PersistenceSniper](https://github.com/last-byte/PersistenceSniper) | Windows persistence hunting | Detection coverage checklist and audit test cases | Repository uses MIT with Commons Clause restriction; do not bundle or redistribute without resolving commercial-use restrictions. Reimplement independently from documented behaviors where appropriate. |
| [Owlyshield](https://github.com/SitinCloud/Owlyshield) | Application protection against exploitation, command/control, exfiltration and impact | Research reference for application-centric protection | Higher-risk/complex response layer; defer until telemetry and rollback are mature. Review current code/license and driver requirements. |
| [Kanvas](https://github.com/WithSecureOpenSource/Kanvas) | Incident-response case management and investigation documentation | Inspiration for incident case records, evidence, timeline and analyst notes | GPL-3.0; use workflows as inspiration, not copied code unless the project accepts GPL obligations. |
| [DFIR Playbooks](https://github.com/regantemudo/dfir-playbooks) | Practical investigation and response procedures | Convert selected safe procedures into local guided response playbooks | Review every playbook for provenance, accuracy and license before adapting. |
| [Awesome Incident Response](https://github.com/meirwah/awesome-incident-response) | Curated catalog of incident-response tools | Discovery index for future integrations | A directory, not an engine; vet individual tools separately. |
| [Awesome YARA](https://github.com/pedramamini/awesome-yara) | Curated YARA rules, tools and researchers | Rule-source discovery | Treat every linked ruleset as separately licensed and validate rules before enabling. |

## Recommended composition

1. **Telemetry:** one primary sensor, with Fibratus as the first Windows candidate and Rustinel as the comparator. Do not double-collect unless a coverage test demonstrates a need.
2. **Baseline antivirus:** Microsoft Defender, controlled through supported interfaces.
3. **Custom scanning:** YARA-X candidate, with individually reviewed rule packs.
4. **Optional secondary scanner:** ClamAV as an isolated adapter only after licensing and packaging review.
5. **System audit:** original read-only checks informed by Wazuh module design and PersistenceSniper detection coverage.
6. **Incident workflow:** evidence timeline and guided response playbooks informed by Kanvas and DFIR references.
7. **Protection:** user-approved Windows Firewall actions first. Defer driver-level or automatic application shielding.

## Licensing and supply-chain gate

Important license findings from the supplied repositories: ClamAV is GPLv2; Wazuh contains GPL-2.0 and AGPL-3.0 components; Kanvas is GPL-3.0; PersistenceSniper adds a Commons Clause restriction to MIT; OpenEDR uses the Comodo Available Source License with free-application-only conditions; Owlyshield is EUPL-1.2; Rustinel is Apache-2.0; and YARA-X is BSD-3-Clause. Fibratus is presented upstream under Apache-2.0. These are not interchangeable. Obtain legal review before distributing a combined binary or modifying/reusing copyleft components.

Before adding any upstream source, binary, rule pack or script:
- Pin an exact release/tag/commit and record its SHA.
- Read the license at that revision, plus licenses of bundled dependencies and rules.
- Record attribution, notices, source-offer and redistribution obligations.
- Review security policy, release signing and update channel.
- Generate an SBOM for packaged components.
- Keep upstream integrations replaceable and isolated behind adapters.

A repository being public or “open source” does not mean its code, binaries, rules or detection content can be copied without conditions.
