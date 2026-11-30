# Certified widget descriptors and discovery

## Thin descriptor

Start with version 1 JSON published at an exact certified path by an application. Use a small index such as `/.well-known/network-nexus-widgets.json` when a publisher serves one or more descriptors. The index binds stable widget IDs to same-origin paths and exact descriptor SHA-256 digests. Keep the descriptor and index independently cacheable. Cap the raw document size, number of descriptors, string sizes, nesting depth and number of ports before parsing or rendering.

Identity consists of the publisher canister principal and a stable widget ID. Include `schemaVersion`, widget release version, title, canonical origin, normalized absolute entry path, supported `network-nexus/0.1` protocol range, input and output port names and profile major versions, bounded configuration schema and defaults, requested capabilities and exact supported embedding origins. Use a small JSON-schema subset for configuration with no remote references, scripts or arbitrary renderers. Include an optional support or deprecation URL and compatibility status. Treat time-varying health as a separate optional observation with its own timestamp and expiry. A descriptor has no authority to assert that a frame is healthy, embedded or connected.

For IC Widgets, descriptors should represent Activity, inspector, map and Performance as separate entries with their current independently versioned ports and finite inputs. For Jupiter, the Memo Tracker requests external links and declares optional thumbnail presentation. Independently configured tracker instances keep their own titles and subjects. The canister-selection identity stays independent of the measured data. Existing configurations and bindings continue using the current protocol and trusted catalogue.

## Trust and installation

Discovery loads a descriptor as inert data following an explicit user action or a reviewed index. The first implementation should preview descriptors in a local conformance tool and emit a trusted-catalogue proposal. Verify exact origin, canonical principal and content digest using certified HTTP responses. Refuse redirects, query and fragment entry paths, unsupported schemas or capabilities, cross-origin references and invalid or cyclic compositions. Serve the emitted catalogue through the existing host package. A descriptor is a request for an embedding or sandbox capability. The trusted host catalogue approves it separately. Keep the current CSP and allowlisted origin and path enforcement. Saved dashboards store only configuration, stable descriptor references and bindings. They cannot introduce or upgrade permissions themselves.

A content change, origin change, incompatible port major or new capability triggers explicit reapproval. A removed or unavailable descriptor reports its status while preserving the saved configuration. A stale descriptor may remain inspectable as data, and mounting still requires a trusted compatible catalogue entry. Do not fetch or run discovery content automatically on opening a dashboard. Start with canonical IC gateway origins. Custom domains can be display aliases until separately verified and allowed by host policy.

## Conformance gate

Use the existing disposable host and the actual IC Widgets and Jupiter certified frontend packages. Turn their current accepted catalogue entries into fixtures. Validate valid and malformed descriptors, exact origin and entry path, signature and digest mismatches, unavailable entries, port-major mismatches, defaults, removed capabilities, capability escalation from saved configurations, and rejection of outside origins and redirects. Use real MessagePort browser tests for parent and frame identity, session and generation rollover, stale or duplicate sequences, replacement or invalidation, bounded inputs and no auto-execution. Check mixed versions and confirm the current NNS and Jupiter dashboards still open from saved documents. Keep attention and user accounts outside the first gate.

The deliverable for the next development gate is the schema, a validator, conformance fixtures and an inert preview that emits a reviewed catalogue file. A marketplace, automatic public installs and host-wide CSP changes are outside that gate. [Existing widget contract](../WIDGET_CONTRACT.md)


## Non-blocking gallery maintenance

- Unify shared tracker submission handling when the ordinary pane and standalone document next need a change.
- Share observation-status rendering across the tracker entry points.
- Measure larger fleets before changing loading behavior for independently configured instances.
- Consider optional thumbnail presentation for other specialist widgets when it improves their workflows.

The fleet uses independently configured trackers. Monitoring-only Historian enrollment remains a separate product and authorization decision.
