# Network Nexus canonical port compatibility candidate

[Draft PR #10](https://github.com/aodl/Network_Nexus/pull/10) uses one signature for catalogue approval, runtime mounting and frame identity. Directions, identifier, profile, major and configuration version still distinguish incompatible contracts. The browser loaded a saved dashboard with reordered input and output ports, delivered the live fixture bindings, and refused a saved widget with the wrong configuration version. The host contains no specialist routing.

The package embeds the existing production catalogue and the tested host source. Candid is bidirectionally compatible. Local host, descriptor certificate, Rust and browser checks passed, as did both hosted jobs. The published PR #9 host is the rollback package.

- [Candidate manifest](manifest.json)
- [Candidate host](packages/nx_host.wasm.gz)
- [Exact rollback host](rollback/nx_host.wasm.gz)

This candidate can wait for a later host release window. It is independent of the Reviewer API and IC Widgets frontend changes.
